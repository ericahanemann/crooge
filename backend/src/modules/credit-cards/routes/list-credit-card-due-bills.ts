import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { monthQuerySchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { monthRange } from "../../transactions/month-range.ts";
import { billStatus, sumByWindow } from "../bill.ts";
import {
  cardSchedules,
  cycleDateFilter,
  getCycleForDate,
  schedulesInclude,
  shiftCycleMonth,
} from "../billing-cycle.ts";
import { creditCardDueBillResponseSchema } from "../schemas.ts";
import { apiBrand } from "../serialize.ts";

const toDateString = (date: Date) => date.toISOString().slice(0, 10);

/**
 * For each of the caller's non-archived cards (oldest first, same order as
 * `GET /credit-cards`): the bill due in `month` and the unpaid total due
 * after it. Built for the Monthly page's card tile, which used to derive
 * both from `GET /credit-cards` → `GET /credit-cards/:id` + `/bills` (13
 * queries, five waits deep) just to show one bill and one sum.
 *
 * Three queries however many cards or bills there are, in two waits: the
 * cards, then their bill rows and their transactions in parallel. Running
 * those two together means the transaction query can't be bounded by the
 * bill rows it hasn't seen yet, so it takes everything from the earliest
 * window that could matter onwards: a bill due in `month` closed in `month`
 * or the one before it (`dueDateForClosing` never puts a due date further
 * out), so nothing older than that cycle's window can count. Viewing a
 * month far in the past therefore also reads the (already paid) cycles
 * between it and today — fine at one person's volume, and still one query.
 *
 * Only the currently open cycle is synthesized when it has no bill row yet
 * (same rule as `GET /credit-cards/:id`'s `currentBill`); any other cycle
 * without a row has had nothing charged to it, so it's not a bill.
 */
export async function listCreditCardDueBills(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/credit-cards/due-bills",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["credit-cards"],
        summary: "List each card's bill due in a month",
        security: [{ bearerAuth: [] }],
        querystring: monthQuerySchema,
        response: { 200: z.array(creditCardDueBillResponseSchema) },
      },
    },
    async (request, reply) => {
      const { month } = request.query;
      const { start: monthStart, end: monthEnd } = monthRange(month);
      const now = new Date();

      const cards = await prisma.creditCard.findMany({
        where: { userId: request.user.sub, archivedAt: null },
        orderBy: { createdAt: "asc" },
        include: schedulesInclude,
      });
      if (cards.length === 0) return reply.status(200).send([]);

      const perCard = cards.map((card) => {
        const schedules = cardSchedules(card);
        return {
          card,
          schedules,
          current: getCycleForDate(schedules, now),
        };
      });

      const [billRows, transactions] = await Promise.all([
        prisma.creditCardBill.findMany({
          where: {
            OR: [
              {
                creditCardId: { in: cards.map((card) => card.id) },
                dueDate: { gte: monthStart },
              },
              // The open cycle's row, if any, so it isn't synthesized twice.
              ...perCard.map(({ card, current }) => ({
                creditCardId: card.id,
                cycleMonth: current.cycleMonth,
              })),
            ],
          },
          orderBy: { cycleMonth: "asc" },
        }),
        prisma.transaction.findMany({
          where: {
            OR: perCard.map(({ card, schedules }) => ({
              creditCardId: card.id,
              date: {
                gte: cycleDateFilter(schedules, shiftCycleMonth(month, -1)).gte,
              },
            })),
          },
          select: { creditCardId: true, date: true, amount: true },
        }),
      ]);

      const result = perCard.map(({ card, schedules, current }) => {
        const cycles = billRows
          .filter((row) => row.creditCardId === card.id)
          .map((row) => ({
            cycleMonth: row.cycleMonth,
            closingDate: row.closingDate,
            dueDate: row.dueDate,
            paidAt: row.paidAt,
          }));
        if (!cycles.some((c) => c.cycleMonth === current.cycleMonth)) {
          cycles.push({ ...current, paidAt: null });
          cycles.sort((a, b) => a.cycleMonth.localeCompare(b.cycleMonth));
        }

        const relevant = cycles.filter((c) => c.dueDate >= monthStart);
        const amounts = sumByWindow(
          transactions.filter((row) => row.creditCardId === card.id),
          relevant.map((c) => cycleDateFilter(schedules, c.cycleMonth)),
        );

        // Earliest cycle first, so if a schedule change ever lands two due
        // dates in one month, the older bill is the one shown.
        const dueIndex = relevant.findIndex((c) => c.dueDate < monthEnd);
        const due = relevant[dueIndex];

        let upcomingCents = 0;
        relevant.forEach((c, i) => {
          if (c.dueDate >= monthEnd && !c.paidAt) {
            upcomingCents += Math.round((amounts[i] ?? 0) * 100);
          }
        });

        return {
          card: { id: card.id, name: card.name, brand: apiBrand(card.brand) },
          bill: due
            ? {
                month: due.cycleMonth,
                amount: amounts[dueIndex] ?? 0,
                status: billStatus(due, current.cycleMonth),
                closingDate: toDateString(due.closingDate),
                dueDate: toDateString(due.dueDate),
              }
            : null,
          upcomingTotal: upcomingCents / 100,
        };
      });

      return reply.status(200).send(result);
    },
  );
}

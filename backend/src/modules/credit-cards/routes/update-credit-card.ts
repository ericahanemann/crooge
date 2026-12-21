import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { getAvailableCredit } from "../bill.ts";
import {
  cardSchedules,
  datesForCycleMonth,
  firstCycleForNewSchedule,
  schedulesInclude,
} from "../billing-cycle.ts";
import { creditCardSummaryResponseSchema } from "../schemas.ts";
import { serializeCreditCardSummary } from "../serialize.ts";
import {
  BRAND_TO_DB,
  createCreditCardBodySchema,
} from "./create-credit-card.ts";

/**
 * Updates a card's own fields (name/brand/limit/closing+due day). A new
 * closing/due day doesn't rewrite history: it's recorded as a new
 * `CreditCardSchedule` row starting at `firstCycleForNewSchedule` (the open
 * cycle, or the next one if the new closing day has already passed this
 * month), so every earlier cycle — paid or not — keeps the dates and the
 * purchase window it actually had. Only bills from that cycle on have their
 * stored `closingDate`/`dueDate` refreshed to the new schedule.
 */
export async function updateCreditCard(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/credit-cards/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["credit-cards"],
        summary: "Update a credit card",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: createCreditCardBodySchema,
        response: {
          200: creditCardSummaryResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const body = request.body;

      const existing = await prisma.creditCard.findFirst({
        where: { id, userId: request.user.sub, archivedAt: null },
        include: schedulesInclude,
      });
      if (!existing) {
        return reply.status(404).send({ message: "credit card not found" });
      }

      const scheduleChanged =
        body.closingDay !== existing.closingDay ||
        body.dueDay !== existing.dueDay;

      // One update per refreshed bill, and every long installment purchase
      // adds a dozen future bills — against the remote prod database that
      // can outgrow Prisma's default 5s interactive-transaction timeout.
      // Each bill's dates differ, so this can't collapse into one updateMany.
      const card = await prisma.$transaction(
        async (tx) => {
          const updated = await tx.creditCard.update({
            where: { id },
            data: {
              name: body.name,
              brand: BRAND_TO_DB[body.brand],
              limit: body.limit,
              closingDay: body.closingDay,
              dueDay: body.dueDay,
            },
          });
          if (!scheduleChanged) {
            return { ...updated, schedules: existing.schedules };
          }

          const previousSchedules = cardSchedules(existing);
          const effectiveFrom = firstCycleForNewSchedule(
            previousSchedules,
            body.closingDay,
            new Date(),
          );

          // A card created outside the API has no history rows yet — record
          // the schedule it's had all along before adding the new one.
          if (existing.schedules.length === 0) {
            await tx.creditCardSchedule.createMany({
              data: previousSchedules.map((schedule) => ({
                creditCardId: id,
                ...schedule,
              })),
            });
          }
          // A change already made for this same cycle (or a later one) is
          // superseded by this one.
          await tx.creditCardSchedule.deleteMany({
            where: { creditCardId: id, effectiveFrom: { gte: effectiveFrom } },
          });
          await tx.creditCardSchedule.create({
            data: {
              creditCardId: id,
              effectiveFrom,
              closingDay: body.closingDay,
              dueDay: body.dueDay,
            },
          });
          const schedules = await tx.creditCardSchedule.findMany({
            where: { creditCardId: id },
            ...schedulesInclude.schedules,
          });

          const billsToRefresh = await tx.creditCardBill.findMany({
            where: { creditCardId: id, cycleMonth: { gte: effectiveFrom } },
          });
          for (const bill of billsToRefresh) {
            const { closingDate, dueDate } = datesForCycleMonth(
              schedules,
              bill.cycleMonth,
            );
            await tx.creditCardBill.update({
              where: { id: bill.id },
              data: { closingDate, dueDate },
            });
          }

          return { ...updated, schedules };
        },
        { timeout: 30_000 },
      );

      const available = await getAvailableCredit(card, cardSchedules(card));

      return reply
        .status(200)
        .send(serializeCreditCardSummary(card, available));
    },
  );
}

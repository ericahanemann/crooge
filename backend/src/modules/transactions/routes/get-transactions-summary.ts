import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { monthQuerySchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { materializeOverdueBills } from "../../credit-cards/materialize-bill-transaction.ts";
import { toCents } from "../../shared-expenses/split.ts";
import { materializeRecurringOccurrences } from "../materialize-recurring-occurrences.ts";
import { monthRange } from "../month-range.ts";

const summaryResponseSchema = z
  .object({
    balance: z
      .number()
      .describe(
        "This month's net (income − spent − saved + withdrawn) across all non-card transactions — resets every month, same date range as income/spent. Not a carried-forward running total.",
      ),
    income: z
      .number()
      .describe(
        "Sum of the requested month's income, excluding credit card transactions.",
      ),
    spent: z
      .number()
      .describe(
        "Sum of the requested month's expenses, excluding credit card transactions. Money put into envelopes isn't spent, so it's not here.",
      ),
    saved: z.number().describe("Put into envelopes this month."),
    withdrawn: z
      .number()
      .describe("Taken out of envelopes this month. Not part of `income`."),
  })
  .describe(
    "A card purchase itself is excluded from every field: it hits the card's bill, not the account balance. Once the bill's due date arrives (or it's paid early), the bill materializes into a real, read-only, non-card Transaction — see `credit-cards/materialize-bill-transaction.ts` — and from that point on IS counted here like any other expense.",
  );

/** Balance + this month's income/spent/saved/withdrawn, for the Monthly page's summary cards. */
export async function getTransactionsSummary(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/transactions/summary",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["transactions"],
        summary: "Get a month's balance and what it's made of",
        security: [{ bearerAuth: [] }],
        querystring: monthQuerySchema,
        response: { 200: summaryResponseSchema },
      },
    },
    async (request, reply) => {
      const { month } = request.query;
      const userId = request.user.sub;
      const { start, end } = monthRange(month);

      await materializeOverdueBills(userId);
      await materializeRecurringOccurrences(userId, start, end);

      const monthWhere = {
        userId,
        creditCardId: null,
        date: { gte: start, lt: end },
      };
      // Grouped scans instead of a SUM per type.
      const [ordinary, envelopes] = await Promise.all([
        prisma.transaction.groupBy({
          by: ["type"],
          _sum: { amount: true },
          where: { ...monthWhere, envelopeEntryId: null },
        }),
        prisma.transaction.groupBy({
          by: ["type"],
          _sum: { amount: true },
          where: { ...monthWhere, envelopeEntryId: { not: null } },
        }),
      ]);
      const centsOf = (totals: typeof ordinary, type: "INCOME" | "EXPENSE") =>
        toCents(totals.find((row) => row.type === type)?._sum.amount ?? 0);

      const income = centsOf(ordinary, "INCOME");
      const spent = centsOf(ordinary, "EXPENSE");
      const saved = centsOf(envelopes, "EXPENSE");
      const withdrawn = centsOf(envelopes, "INCOME");

      return reply.status(200).send({
        balance: (income - spent - saved + withdrawn) / 100,
        income: income / 100,
        spent: spent / 100,
        saved: saved / 100,
        withdrawn: withdrawn / 100,
      });
    },
  );
}

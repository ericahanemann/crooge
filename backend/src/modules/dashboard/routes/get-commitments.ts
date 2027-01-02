import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { todayInBrazil } from "../../envelopes/calendar.ts";
import { loadCommitments } from "../commitments.ts";
import { commitmentsResponseSchema } from "../schemas.ts";
import { typicalIncome } from "../typical-income.ts";

/**
 * The dashboard's headline. Apart from `GET /dashboard/insights` because the
 * page can't show anything before it, so it only waits for the database, and
 * never for the CDI that the envelopes may need from the Central Bank.
 */
export async function getCommitments(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/dashboard/commitments",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["dashboard"],
        summary: "Get what the next months already have to pay for",
        security: [{ bearerAuth: [] }],
        response: { 200: commitmentsResponseSchema },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const currentMonth = todayInBrazil().slice(0, 7);
      const [{ months, release }, income, anyExpense] = await Promise.all([
        loadCommitments(userId, currentMonth),
        typicalIncome(userId, currentMonth),
        prisma.transaction.findFirst({
          where: { userId, type: "EXPENSE", envelopeEntryId: null },
          select: { id: true },
        }),
      ]);

      return reply.status(200).send({
        hasExpenses: anyExpense !== null,
        months: months.map(({ month, recurring, cardBills, installments }) => ({
          month,
          total: (recurring + cardBills + installments) / 100,
          recurring: recurring / 100,
          cardBills: cardBills / 100,
          installments: installments / 100,
        })),
        typicalIncome: income === undefined ? undefined : income / 100,
        release: release && {
          month: release.month,
          amount: release.cents / 100,
          descriptions: release.descriptions,
        },
      });
    },
  );
}

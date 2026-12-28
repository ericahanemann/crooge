import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { dueDateFilter } from "../due.ts";
import { sharedExpenseBalanceSchema } from "../schemas.ts";

/** Totals per person. The two directions are kept apart: debts aren't offset against each other. */
export async function getSharedExpensesSummary(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/shared-expenses/summary",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Get what the caller and each other person owe each other",
        security: [{ bearerAuth: [] }],
        response: {
          200: sharedExpenseBalanceSchema
            .array()
            .describe(
              "Everyone the caller has an unpaid share with, friend or not (removing a friend doesn't settle debts), by name.",
            ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const unpaid = {
        OR: [{ ownerId: userId }, { friendId: userId }],
        status: "PENDING" as const,
      };

      const [counts, dueTotals] = await Promise.all([
        prisma.sharedExpense.groupBy({
          by: ["ownerId", "friendId"],
          where: unpaid,
          _count: true,
        }),
        prisma.sharedExpense.groupBy({
          by: ["ownerId", "friendId"],
          where: { ...unpaid, date: dueDateFilter() },
          _sum: { amount: true },
        }),
      ]);

      const otherId = (pair: { ownerId: string; friendId: string }) =>
        pair.ownerId === userId ? pair.friendId : pair.ownerId;
      const people = await prisma.user.findMany({
        where: { id: { in: counts.map(otherId) } },
        select: { id: true, name: true, avatarUrl: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      });

      return reply.status(200).send(
        people.map((user) => ({
          user,
          owedByMe: Number(
            dueTotals.find((t) => t.ownerId === user.id)?._sum.amount ?? 0,
          ),
          owedToMe: Number(
            dueTotals.find((t) => t.friendId === user.id)?._sum.amount ?? 0,
          ),
          unpaidCount: counts
            .filter((c) => otherId(c) === user.id)
            .reduce((sum, c) => sum + c._count, 0),
        })),
      );
    },
  );
}

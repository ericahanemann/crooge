import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { Prisma } from "../../../generated/prisma/client.ts";
import { prisma } from "../../../lib/prisma.ts";
import { dueDateFilter, upcomingDateFilter } from "../due.ts";
import { sharedExpensesPageResponseSchema } from "../schemas.ts";
import { serializeSharedExpense, sharedExpenseInclude } from "../serialize.ts";

const listSharedExpensesQuerySchema = z.object({
  direction: z
    .enum(["owed_by_me", "owed_to_me"])
    .describe("Whose turn it is to pay: the caller's or their friends'."),
  view: z
    .enum(["due", "upcoming", "declined", "paid"])
    .default("due")
    .describe(
      "`due`: unpaid, from expenses up to the end of this month, plus (for `owed_by_me`) received ones whose expense the caller was offered to add. " +
        "`upcoming`: unpaid, from later months. " +
        "`declined`: one entry per purchase, the first declined installment standing for the later ones. " +
        "`paid`: most recent expense first; the other views start from the oldest.",
    ),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

type Query = z.infer<typeof listSharedExpensesQuerySchema>;

function viewFilter({
  view,
  direction,
}: Query): Prisma.SharedExpenseWhereInput {
  switch (view) {
    case "due": {
      const due = { status: "PENDING" as const, date: dueDateFilter() };
      return direction === "owed_by_me"
        ? { OR: [due, { expensePromptOpen: true }] }
        : due;
    }
    case "upcoming":
      return { status: "PENDING", date: upcomingDateFilter() };
    case "declined":
      return { status: "DECLINED" };
    case "paid":
      return { status: "PAID" };
  }
}

export async function listSharedExpenses(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/shared-expenses",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "List what the caller owes, or what they're owed",
        security: [{ bearerAuth: [] }],
        querystring: listSharedExpensesQuerySchema,
        response: { 200: sharedExpensesPageResponseSchema },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { direction, view, page, pageSize } = request.query;

      const where = {
        ...(direction === "owed_by_me"
          ? { friendId: userId }
          : { ownerId: userId }),
        ...viewFilter(request.query),
      };
      const order = view === "paid" ? ("desc" as const) : ("asc" as const);
      const onePerPurchase = view === "declined";

      const [rows, total] = await Promise.all([
        prisma.sharedExpense.findMany({
          where,
          include: sharedExpenseInclude,
          distinct: onePerPurchase ? ["seriesId"] : undefined,
          // `id` keeps page boundaries stable: shares are inserted in bulk,
          // so neither `date` nor `createdAt` is unique.
          orderBy: [{ date: order }, { createdAt: order }, { id: "asc" }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        onePerPurchase
          ? prisma.sharedExpense
              .groupBy({ by: ["seriesId"], where })
              .then((groups) => groups.length)
          : prisma.sharedExpense.count({ where }),
      ]);

      return reply.status(200).send({
        items: rows.map((row) => serializeSharedExpense(row, userId)),
        total,
        page,
        pageSize,
      });
    },
  );
}

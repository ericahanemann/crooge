import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { lockExpense } from "../../shared-expenses/shares.ts";

/**
 * Deletes a transaction. A one-time row just deletes itself. An installment
 * occurrence cancels the series from that occurrence's date forward
 * (inclusive) — every other row sharing its `groupId` dated on or after it
 * is deleted too, while earlier occurrences stay as history. A recurring
 * occurrence does the same, but "cancel forward" means setting
 * `RecurringSeries.endDate` to that occurrence's date (so
 * `materialize-recurring-occurrences.ts` never materializes another one on
 * or after it) in addition to deleting the already-materialized rows in that
 * range. A row materialized from a credit card bill (`creditCardBillId` set)
 * can't be deleted at all — it's a side effect of the bill, not a
 * transaction the user filed directly.
 *
 * What friends still owe for a deleted expense goes with it. A share that
 * was already paid stays, detached from the expense (`onDelete: SetNull`),
 * because that money did change hands. The expense is locked before its
 * unpaid shares are looked up, so that a payment being undone at the same
 * time can't leave one behind (see `undoPayment`).
 */
export async function deleteTransaction(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/transactions/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["transactions"],
        summary: "Delete a transaction",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          204: z
            .void()
            .describe(
              "Deleted. For a series, every occurrence from this one forward is gone.",
            ),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "Can't delete a bill-materialized transaction, the payment of a shared expense, or an envelope's deposit or withdrawal.",
          ),
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const userId = request.user.sub;

      const existing = await prisma.transaction.findFirst({
        where: { id, userId },
      });
      if (!existing) {
        return reply.status(404).send({ message: "transaction not found" });
      }
      if (existing.creditCardBillId) {
        return reply
          .status(409)
          .send({ message: "can't delete a bill-materialized transaction" });
      }
      if (existing.settledShareId) {
        return reply.status(409).send({
          message:
            "can't delete the payment of a shared expense — undo it instead",
        });
      }
      if (existing.envelopeEntryId) {
        return reply.status(409).send({
          message: "can't delete an envelope's transaction — change its entry",
        });
      }

      if (existing.timing === "ONE_TIME") {
        await prisma.$transaction([
          lockExpense(prisma, existing),
          prisma.sharedExpense.deleteMany({
            where: { transactionId: id, status: { not: "PAID" } },
          }),
          prisma.transaction.delete({ where: { id } }),
        ]);
      } else if (existing.timing === "INSTALLMENT" && existing.groupId) {
        const fromHereOn = {
          userId,
          groupId: existing.groupId,
          date: { gte: existing.date },
        };
        await prisma.$transaction([
          lockExpense(prisma, existing),
          prisma.sharedExpense.deleteMany({
            where: { transaction: fromHereOn, status: { not: "PAID" } },
          }),
          prisma.transaction.deleteMany({ where: fromHereOn }),
        ]);
      } else if (
        existing.timing === "RECURRING" &&
        existing.recurringSeriesId
      ) {
        await prisma.$transaction([
          prisma.recurringSeries.update({
            where: { id: existing.recurringSeriesId },
            data: { endDate: existing.date },
          }),
          prisma.transaction.deleteMany({
            where: {
              userId,
              recurringSeriesId: existing.recurringSeriesId,
              date: { gte: existing.date },
            },
          }),
        ]);
      } else {
        await prisma.transaction.delete({ where: { id } });
      }

      return reply.status(204).send();
    },
  );
}

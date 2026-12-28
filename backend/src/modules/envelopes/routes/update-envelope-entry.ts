import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { updateEntry } from "../entries.ts";
import { prepareLedger } from "../load-ledger.ts";
import {
  cdiUnavailableResponse,
  entryAmountSchema,
  entryDateSchema,
  entryParamsSchema,
  insufficientFundsResponse,
} from "../schemas.ts";

const bodySchema = z.object({
  amount: entryAmountSchema,
  date: entryDateSchema,
});

/** Corrects an entry, and its transaction in the month if it has one. */
export async function updateEnvelopeEntry(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/envelopes/:id/entries/:entryId",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Change an entry's amount and date",
        security: [{ bearerAuth: [] }],
        params: entryParamsSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`envelope_archived`, or `entry_not_editable`: adjustments can only be deleted. `emptied_later`: the change would put a deposit before everything was taken out.",
          ),
          422: insufficientFundsResponse,
          503: cdiUnavailableResponse,
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, entryId } = request.params;
      const { amount, date } = request.body;

      const readLedger = await prepareLedger(userId, id, date);
      await prisma.$transaction((tx) =>
        updateEntry(tx, readLedger, userId, id, entryId, {
          amount,
          date: new Date(date),
        }),
      );

      return reply.status(204).send();
    },
  );
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { updateEntry } from "../entries.ts";
import {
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
            "`envelope_archived`, or `entry_not_editable`: adjustments can only be deleted.",
          ),
          422: insufficientFundsResponse,
        },
      },
    },
    async (request, reply) => {
      const { id, entryId } = request.params;
      const { amount, date } = request.body;

      await prisma.$transaction((tx) =>
        updateEntry(tx, request.user.sub, id, entryId, {
          amount,
          date: new Date(date),
        }),
      );

      return reply.status(204).send();
    },
  );
}

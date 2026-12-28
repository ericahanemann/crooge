import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { deleteEntry } from "../entries.ts";
import { prepareLedger } from "../load-ledger.ts";
import {
  cdiUnavailableResponse,
  entryParamsSchema,
  insufficientFundsResponse,
} from "../schemas.ts";

export async function deleteEnvelopeEntry(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/envelopes/:id/entries/:entryId",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Delete an entry, and its transaction in the month",
        security: [{ bearerAuth: [] }],
        params: entryParamsSchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe("`envelope_archived`."),
          422: insufficientFundsResponse,
          503: cdiUnavailableResponse,
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, entryId } = request.params;

      const readLedger = await prepareLedger(userId, id);
      await prisma.$transaction((tx) =>
        deleteEntry(tx, readLedger, userId, id, entryId),
      );

      return reply.status(204).send();
    },
  );
}

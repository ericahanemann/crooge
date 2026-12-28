import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { detach, lockWithSharing } from "../sharing.ts";

/**
 * Deletes an envelope as if it had never existed: its entries go with it,
 * and so do their transactions, which changes the balance of past months.
 * Archiving (`PATCH /envelopes/:id`) is the way to put one away and keep
 * the history.
 *
 * For a shared one that's only the caller's part: they leave, and the others
 * go on.
 */
export async function deleteEnvelope(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/envelopes/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Delete an envelope and everything recorded in it",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: { 204: z.void(), 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      await prisma.$transaction(async (tx) => {
        const { envelope, shared } = await lockWithSharing(
          tx,
          request.user.sub,
          id,
        );
        if (shared) await detach(tx, shared, envelope);
        await tx.envelope.delete({ where: { id } });
      });
      return reply.status(204).send();
    },
  );
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";

/**
 * Deletes an envelope as if it had never existed: its entries go with it,
 * and so do their transactions, which changes the balance of past months.
 * Archiving (`PATCH /envelopes/:id`) is the way to put one away and keep
 * the history.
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
      const { count } = await prisma.envelope.deleteMany({
        where: { id: request.params.id, userId: request.user.sub },
      });
      if (count === 0) {
        return reply.status(404).send({ message: "envelope not found" });
      }
      return reply.status(204).send();
    },
  );
}

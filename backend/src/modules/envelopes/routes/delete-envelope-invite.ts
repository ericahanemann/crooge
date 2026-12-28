import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { dropInvite } from "../sharing.ts";

export async function deleteEnvelopeInvite(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/envelope-invites/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Decline an invitation, or cancel one as the manager",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: { 204: z.void(), 404: errorResponseSchema },
      },
    },
    async (request, reply) => {
      await prisma.$transaction((tx) =>
        dropInvite(tx, request.user.sub, request.params.id),
      );
      return reply.status(204).send();
    },
  );
}

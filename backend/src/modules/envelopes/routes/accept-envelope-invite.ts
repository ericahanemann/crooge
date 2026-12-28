import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { newPartSchema } from "../schemas.ts";
import { acceptInvite } from "../sharing.ts";

export async function acceptEnvelopeInvite(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/envelope-invites/:id/accept",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Join a shared envelope with a part of one's own",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: newPartSchema,
        response: {
          201: z
            .object({ envelopeId: z.uuid() })
            .describe("The caller's own part."),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`not_friends` or `currency_mismatch`: no longer possible since the invitation. `cdi_requires_brl`.",
          ),
        },
      },
    },
    async (request, reply) => {
      const envelopeId = await prisma.$transaction((tx) =>
        acceptInvite(tx, request.user.sub, request.params.id, request.body),
      );
      return reply.status(201).send({ envelopeId });
    },
  );
}

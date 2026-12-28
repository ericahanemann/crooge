import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { envelopeInviteResponseSchema } from "../schemas.ts";

export async function listEnvelopeInvites(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/envelope-invites",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "List the invitations the caller hasn't answered",
        security: [{ bearerAuth: [] }],
        response: { 200: envelopeInviteResponseSchema.array() },
      },
    },
    async (request, reply) => {
      const invites = await prisma.envelopeInvite.findMany({
        where: { userId: request.user.sub },
        select: {
          id: true,
          sharedEnvelope: { select: { name: true } },
          invitedBy: { select: { id: true, name: true, avatarUrl: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return reply.status(200).send(
        invites.map(({ id, sharedEnvelope, invitedBy }) => ({
          id,
          name: sharedEnvelope.name,
          invitedBy,
        })),
      );
    },
  );
}

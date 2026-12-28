import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { dropInvitesBetween } from "../../envelopes/sharing.ts";

/** What they already share, expenses and envelopes, stays. Invitations to share more envelopes don't. */
export async function deleteFriendship(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/friendships/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["friendships"],
        summary:
          "Remove a friend, decline an incoming request, or cancel a sent request",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          204: z.void().describe("Deleted."),
          404: errorResponseSchema.describe(
            "No friendship or request with this id belonging to the authenticated user.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      const friendship = await prisma.friendship.findFirst({
        where: {
          id,
          OR: [{ requesterId: userId }, { addresseeId: userId }],
        },
      });

      if (!friendship) {
        return reply.status(404).send({ message: "friendship not found" });
      }

      await prisma.$transaction(async (tx) => {
        await tx.friendship.delete({ where: { id } });
        await dropInvitesBetween(
          tx,
          friendship.requesterId,
          friendship.addresseeId,
        );
      });

      return reply.status(204).send();
    },
  );
}

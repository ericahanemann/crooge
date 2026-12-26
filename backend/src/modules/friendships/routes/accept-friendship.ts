import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { friendshipResponseSchema } from "../schemas.ts";
import { serializeFriendship } from "../serialize.ts";

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} as const;

export async function acceptFriendship(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/friendships/:id/accept",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["friendships"],
        summary: "Accept a pending friend request",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        response: {
          200: friendshipResponseSchema,
          404: errorResponseSchema.describe(
            "No pending incoming request with this id.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      const friendship = await prisma.friendship.findFirst({
        where: { id, addresseeId: userId, status: "PENDING" },
      });

      if (!friendship) {
        return reply.status(404).send({ message: "friend request not found" });
      }

      const updated = await prisma.friendship.update({
        where: { id },
        data: { status: "ACCEPTED" },
        include: {
          requester: { select: userSelect },
          addressee: { select: userSelect },
        },
      });

      return reply.status(200).send(serializeFriendship(updated, userId));
    },
  );
}

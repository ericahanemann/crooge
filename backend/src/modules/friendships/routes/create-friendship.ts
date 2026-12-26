import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { friendshipResponseSchema } from "../schemas.ts";
import { serializeFriendship } from "../serialize.ts";

const bodySchema = z.object({
  email: z.email(),
});

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} as const;

export async function createFriendship(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/friendships",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["friendships"],
        summary: "Send a friend request",
        security: [{ bearerAuth: [] }],
        body: bodySchema,
        response: {
          201: friendshipResponseSchema,
          400: errorResponseSchema.describe(
            "Cannot send a friend request to yourself.",
          ),
          404: errorResponseSchema.describe(
            "No account found with this email.",
          ),
          409: errorResponseSchema.describe(
            "Already friends, request already sent, or the other user already sent you a request.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { email } = request.body;

      const addressee = await prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (!addressee) {
        return reply.status(404).send({ message: "user not found" });
      }

      if (addressee.id === userId) {
        return reply
          .status(400)
          .send({ message: "cannot send a friend request to yourself" });
      }

      // The unique constraint is directional — check both directions.
      const existing = await prisma.friendship.findFirst({
        where: {
          OR: [
            { requesterId: userId, addresseeId: addressee.id },
            { requesterId: addressee.id, addresseeId: userId },
          ],
        },
      });

      if (existing) {
        if (existing.status === "ACCEPTED") {
          return reply
            .status(409)
            .send({ message: "already friends", code: "already_friends" });
        }
        if (existing.requesterId === userId) {
          return reply
            .status(409)
            .send({ message: "request already sent", code: "already_sent" });
        }
        return reply.status(409).send({
          message: "this user already sent you a request",
          code: "pending_incoming",
        });
      }

      const friendship = await prisma.friendship.create({
        data: { requesterId: userId, addresseeId: addressee.id },
        include: {
          requester: { select: userSelect },
          addressee: { select: userSelect },
        },
      });

      return reply.status(201).send(serializeFriendship(friendship, userId));
    },
  );
}

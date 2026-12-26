import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { friendshipResponseSchema } from "../schemas.ts";
import { serializeFriendship } from "../serialize.ts";

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
} as const;

export async function listFriendships(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/friendships",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["friendships"],
        summary: "List all friendships and pending requests",
        security: [{ bearerAuth: [] }],
        response: {
          200: friendshipResponseSchema.array(),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;

      const rows = await prisma.friendship.findMany({
        where: {
          OR: [{ requesterId: userId }, { addresseeId: userId }],
        },
        include: {
          requester: { select: userSelect },
          addressee: { select: userSelect },
        },
        orderBy: { createdAt: "desc" },
      });

      return reply
        .status(200)
        .send(rows.map((row) => serializeFriendship(row, userId)));
    },
  );
}

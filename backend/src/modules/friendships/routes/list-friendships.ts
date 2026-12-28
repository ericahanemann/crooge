import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { friendshipResponseSchema } from "../schemas.ts";
import { friendshipInclude, serializeFriendship } from "../serialize.ts";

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

      const [rows, sharedEnvelopes] = await Promise.all([
        prisma.friendship.findMany({
          where: {
            OR: [{ requesterId: userId }, { addresseeId: userId }],
          },
          include: friendshipInclude,
          orderBy: { createdAt: "desc" },
        }),
        prisma.sharedEnvelope.findMany({
          where: { members: { some: { userId } } },
          select: { name: true, members: { select: { userId: true } } },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return reply.status(200).send(
        rows.map((row) => {
          const other =
            row.requesterId === userId ? row.addresseeId : row.requesterId;
          return serializeFriendship(
            row,
            userId,
            sharedEnvelopes
              .filter(({ members }) => members.some((m) => m.userId === other))
              .map(({ name }) => name),
          );
        }),
      );
    },
  );
}

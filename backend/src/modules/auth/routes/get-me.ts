import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { meResponseSchema } from "../schemas.ts";
import { serializeMe } from "../serialize.ts";

/** Returns the authenticated user's own profile. */
export async function getMe(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/me",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["auth"],
        summary: "Get the current user",
        security: [{ bearerAuth: [] }],
        response: {
          200: meResponseSchema,
          404: errorResponseSchema.describe(
            "The token's subject no longer maps to a real user (e.g. deleted after the token was issued).",
          ),
        },
      },
    },
    async (request, reply) => {
      const [user, pendingFriendRequests] = await Promise.all([
        prisma.user.findUnique({
          where: { id: request.user.sub },
          select: {
            id: true,
            name: true,
            email: true,
            password: true,
            googleId: true,
            avatarUrl: true,
            locale: true,
            theme: true,
            colorTheme: true,
            currency: true,
            savingsRate: true,
          },
        }),
        prisma.friendship.count({
          where: { addresseeId: request.user.sub, status: "PENDING" },
        }),
      ]);
      if (!user) {
        return reply.status(404).send({ message: "user not found" });
      }

      return reply.status(200).send(serializeMe(user, pendingFriendRequests));
    },
  );
}

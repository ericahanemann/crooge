import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { removeMember } from "../sharing.ts";

const paramsSchema = z.object({
  id: z.uuid().describe("The caller's own envelope (UUID)."),
  userId: z
    .uuid()
    .describe(
      "Who goes: the caller, to leave, or someone else, to remove them.",
    ),
});

/** Whoever goes keeps their part, as a personal envelope. */
export async function removeEnvelopeMember(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/envelopes/:id/members/:userId",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Leave a shared envelope, or remove someone from it",
        security: [{ bearerAuth: [] }],
        params: paramsSchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`not_manager`: only the manager can remove someone else.",
          ),
        },
      },
    },
    async (request, reply) => {
      const { id, userId } = request.params;
      await prisma.$transaction((tx) =>
        removeMember(tx, request.user.sub, id, userId),
      );
      return reply.status(204).send();
    },
  );
}

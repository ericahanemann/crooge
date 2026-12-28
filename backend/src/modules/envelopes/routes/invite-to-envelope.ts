import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
  MAX_ENVELOPE_PEOPLE,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { inviteFriends } from "../sharing.ts";

const bodySchema = z.object({
  friendIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_ENVELOPE_PEOPLE)
    .describe("User ids of accepted friends."),
});

/** Shares an envelope, or adds more people to one that already is. Nobody is in until they accept. */
export async function inviteToEnvelope(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/envelopes/:id/invites",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Invite friends to save together",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z
            .void()
            .describe("Also for someone who was already in, or invited."),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`not_friends`, `currency_mismatch`, `not_manager` or `envelope_archived`.",
          ),
          422: errorResponseSchema.describe("`too_many_people`."),
        },
      },
    },
    async (request, reply) => {
      await prisma.$transaction((tx) =>
        inviteFriends(tx, request.user.sub, request.params.id, [
          ...new Set(request.body.friendIds),
        ]),
      );
      return reply.status(204).send();
    },
  );
}

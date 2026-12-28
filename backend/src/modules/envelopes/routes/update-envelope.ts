import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { lockEnvelope, totalCents } from "../entries.ts";
import { envelopeNotEmpty } from "../envelope-error.ts";
import { envelopeNameSchema, goalInputSchema } from "../schemas.ts";

const bodySchema = z
  .object({
    name: envelopeNameSchema.optional(),
    goal: goalInputSchema
      .nullable()
      .optional()
      .describe("Replaces the whole goal. Null removes it."),
    archived: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "at least one field is required",
  });

/** The month's rows carry the envelope's name, so renaming it renames them too. */
export async function updateEnvelope(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/envelopes/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Rename an envelope, change its goal, or archive it",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`envelope_not_empty`: it can't be archived with money in it.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { name, goal, archived } = request.body;

      await prisma.$transaction(async (tx) => {
        const envelope = await lockEnvelope(tx, userId, id);
        if (archived && (await totalCents(tx, id)) !== 0) {
          throw envelopeNotEmpty();
        }

        await tx.envelope.update({
          where: { id },
          data: {
            name,
            ...(goal !== undefined && {
              goalAmount: goal?.amount ?? null,
              goalDate: goal?.date ? new Date(goal.date) : null,
            }),
            ...(archived !== undefined && {
              archivedAt: archived ? (envelope.archivedAt ?? new Date()) : null,
            }),
          },
        });
        if (name !== undefined && name !== envelope.name) {
          await tx.transaction.updateMany({
            where: { userId, envelopeEntry: { envelopeId: id } },
            data: { description: name },
          });
        }
      });

      return reply.status(204).send();
    },
  );
}

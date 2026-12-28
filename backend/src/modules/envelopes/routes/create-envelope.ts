import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../../../lib/prisma.ts";
import {
  entryAmountSchema,
  entryDateSchema,
  envelopeNameSchema,
  envelopeResponseSchema,
  goalInputSchema,
} from "../schemas.ts";
import { serializeEnvelope } from "../serialize.ts";

const bodySchema = z.object({
  name: envelopeNameSchema,
  starting: z
    .object({ amount: entryAmountSchema, date: entryDateSchema })
    .optional()
    .describe(
      "What was already saved before using the app. Counts as deposited, but never came out of a month's balance, so no month is affected.",
    ),
  goal: goalInputSchema.optional(),
});

export async function createEnvelope(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/envelopes",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Create an envelope",
        security: [{ bearerAuth: [] }],
        body: bodySchema,
        response: { 201: envelopeResponseSchema },
      },
    },
    async (request, reply) => {
      const { name, starting, goal } = request.body;

      const { entries, ...envelope } = await prisma.envelope.create({
        data: {
          userId: request.user.sub,
          name,
          goalAmount: goal?.amount,
          goalDate: goal?.date ? new Date(goal.date) : undefined,
          entries: starting && {
            create: {
              kind: "STARTING",
              amount: starting.amount,
              date: new Date(starting.date),
            },
          },
        },
        include: { entries: true },
      });

      return reply.status(201).send(serializeEnvelope(envelope, entries));
    },
  );
}

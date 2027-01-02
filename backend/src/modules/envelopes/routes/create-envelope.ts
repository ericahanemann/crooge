import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { errorResponseSchema } from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { newPartData } from "../create.ts";
import { loadLedgers } from "../load-ledger.ts";
import {
  envelopeNameSchema,
  envelopeResponseSchema,
  goalInputSchema,
  newPartSchema,
} from "../schemas.ts";
import { serializeEnvelope } from "../serialize.ts";
import { viewInclude } from "../shared-view.ts";

const bodySchema = newPartSchema.extend({
  name: envelopeNameSchema,
  goal: goalInputSchema.optional(),
  emergency: z
    .boolean()
    .default(false)
    .describe(
      "Make it the caller's emergency envelope, in place of any other.",
    ),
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
        response: {
          201: envelopeResponseSchema,
          409: errorResponseSchema.describe(
            "`cdi_requires_brl`: the account uses another currency.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { name, goal, emergency, ...part } = request.body;

      const envelope = await prisma.envelope.create({
        data: {
          ...(await newPartData(prisma, userId, part)),
          name,
          goalAmount: goal?.amount,
          goalDate: goal?.date ? new Date(goal.date) : undefined,
          emergencyFor: emergency ? { connect: { id: userId } } : undefined,
        },
        include: viewInclude,
      });

      const { ledgers, cdi } = await loadLedgers([envelope]);
      return reply
        .status(201)
        .send(serializeEnvelope(envelope, ledgers, cdi.annualPercent));
    },
  );
}

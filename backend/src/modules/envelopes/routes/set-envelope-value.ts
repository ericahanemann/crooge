import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
  MAX_MONEY,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { setValue } from "../entries.ts";
import { entryDateSchema, insufficientFundsResponse } from "../schemas.ts";

const bodySchema = z.object({
  value: z
    .number()
    .min(0)
    .max(MAX_MONEY)
    .describe(
      "What the envelope really holds now, e.g. according to the bank.",
    ),
  date: entryDateSchema.describe("The caller's current date."),
});

/** Corrects an envelope's total by recording the difference as an adjustment, which counts as yield and doesn't touch the month. */
export async function setEnvelopeValue(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/envelopes/:id/value",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Correct how much an envelope holds",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void().describe("Also when the value was already right."),
          404: errorResponseSchema,
          409: errorResponseSchema.describe("`envelope_archived`."),
          422: insufficientFundsResponse,
        },
      },
    },
    async (request, reply) => {
      const { value, date } = request.body;

      await prisma.$transaction((tx) =>
        setValue(tx, request.user.sub, request.params.id, {
          value,
          date: new Date(date),
        }),
      );

      return reply.status(204).send();
    },
  );
}

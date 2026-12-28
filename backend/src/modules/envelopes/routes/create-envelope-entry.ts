import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { deposit, withdraw } from "../entries.ts";
import {
  entryAmountSchema,
  entryDateSchema,
  insufficientFundsResponse,
} from "../schemas.ts";

const bodySchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("deposit"),
    amount: entryAmountSchema,
    date: entryDateSchema,
  }),
  z.object({
    kind: z.literal("withdrawal"),
    amount: entryAmountSchema.describe("What the user received."),
    date: entryDateSchema,
    everything: z
      .boolean()
      .default(false)
      .describe(
        "Leaves the envelope empty. `amount` is still what the user received: whatever it differs from the total by is recorded as an adjustment.",
      ),
  }),
]);

/** Puts money into an envelope or takes it out, which also shows up in the month as a read-only transaction. */
export async function createEnvelopeEntry(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/envelopes/:id/entries",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Put money into an envelope, or take it out",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe("`envelope_archived`."),
          422: insufficientFundsResponse,
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { body } = request;
      const movement = { amount: body.amount, date: new Date(body.date) };

      await prisma.$transaction((tx) =>
        body.kind === "deposit"
          ? deposit(tx, userId, id, movement)
          : withdraw(tx, userId, id, {
              ...movement,
              everything: body.everything,
            }),
      );

      return reply.status(204).send();
    },
  );
}

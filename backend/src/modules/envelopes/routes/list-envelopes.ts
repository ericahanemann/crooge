import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { envelopeTotals } from "../ledger.ts";
import { envelopesResponseSchema } from "../schemas.ts";
import { serializeEnvelope } from "../serialize.ts";

/** Every envelope the caller has, for the savings page. Not paginated: people have a handful. */
export async function listEnvelopes(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/envelopes",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "List the caller's envelopes",
        security: [{ bearerAuth: [] }],
        response: { 200: envelopesResponseSchema },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const [envelopes, groups] = await Promise.all([
        prisma.envelope.findMany({
          where: { userId },
          orderBy: { createdAt: "asc" },
        }),
        prisma.envelopeEntry.groupBy({
          by: ["envelopeId", "kind"],
          where: { envelope: { userId } },
          _sum: { amount: true },
        }),
      ]);
      const sums = groups.map(({ envelopeId, kind, _sum }) => ({
        envelopeId,
        kind,
        amount: _sum.amount,
      }));

      return reply.status(200).send({
        ...envelopeTotals(sums),
        envelopes: envelopes.map((envelope) =>
          serializeEnvelope(
            envelope,
            sums.filter((sum) => sum.envelopeId === envelope.id),
          ),
        ),
      });
    },
  );
}

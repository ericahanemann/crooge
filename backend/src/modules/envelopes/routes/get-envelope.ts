import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { envelopeDetailResponseSchema } from "../schemas.ts";
import { serializeEnvelope, serializeEnvelopeEntry } from "../serialize.ts";

const querySchema = z.object({
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(500)
    .default(20)
    .describe("How many entries to return, newest first."),
});

export async function getEnvelope(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/envelopes/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["envelopes"],
        summary: "Get an envelope and its history",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        querystring: querySchema,
        response: {
          200: envelopeDetailResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const envelope = await prisma.envelope.findFirst({
        where: { id, userId: request.user.sub },
      });
      if (!envelope) {
        return reply.status(404).send({ message: "envelope not found" });
      }

      const [groups, entries] = await Promise.all([
        prisma.envelopeEntry.groupBy({
          by: ["kind"],
          where: { envelopeId: id },
          _sum: { amount: true },
          _count: true,
        }),
        prisma.envelopeEntry.findMany({
          where: { envelopeId: id },
          orderBy: [{ date: "desc" }, { createdAt: "desc" }],
          take: request.query.pageSize,
        }),
      ]);

      return reply.status(200).send({
        ...serializeEnvelope(
          envelope,
          groups.map(({ kind, _sum }) => ({ kind, amount: _sum.amount })),
        ),
        entries: {
          items: entries.map(serializeEnvelopeEntry),
          total: groups.reduce((sum, group) => sum + group._count, 0),
        },
      });
    },
  );
}

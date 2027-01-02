import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { loadLedgers } from "../load-ledger.ts";
import { envelopeDetailResponseSchema } from "../schemas.ts";
import { serializeEnvelope, serializeHistoryLine } from "../serialize.ts";
import {
  envelopesInView,
  ledgerOf,
  othersHistory,
  viewInclude,
} from "../shared-view.ts";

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
      const userId = request.user.sub;
      const { id } = request.params;
      const envelope = await prisma.envelope.findFirst({
        where: { id, userId },
        include: viewInclude,
      });
      if (!envelope) {
        return reply.status(404).send({ message: "envelope not found" });
      }

      const { ledgers, cdi } = await loadLedgers(envelopesInView([envelope]));
      const ledger = ledgerOf(ledgers, envelope);
      const { sharedEnvelope } = envelope;
      const { emergencyEnvelope } = envelope.user;
      const others = sharedEnvelope
        ? othersHistory(sharedEnvelope, ledgers, userId)
        : [];
      // Sorting keeps the order of what happened on the same day, so each
      // person's lines stay in the order they came.
      const history = [...others, ...ledger.history].sort((a, b) =>
        a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
      );

      return reply.status(200).send({
        ...serializeEnvelope(envelope, ledgers, cdi.annualPercent),
        // Cut here rather than in the query: the yield and tax lines only
        // exist once the whole history has been worked out.
        entries: {
          items: history
            .toReversed()
            .slice(0, request.query.pageSize)
            .map(serializeHistoryLine),
          total: history.length,
        },
        withdrawable: ledger.withdrawable.map(({ net, tax }) => ({
          net: net / 100,
          tax: tax / 100,
        })),
        otherEmergency:
          emergencyEnvelope?.id === id ? undefined : emergencyEnvelope?.name,
      });
    },
  );
}

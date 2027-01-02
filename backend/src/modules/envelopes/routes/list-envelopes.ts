import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { prisma } from "../../../lib/prisma.ts";
import { suggestedEmergencyGoal } from "../emergency.ts";
import { loadLedgers, monthlyTotals } from "../load-ledger.ts";
import { envelopesResponseSchema } from "../schemas.ts";
import {
  isEmergency,
  serializeEnvelope,
  serializeTotals,
} from "../serialize.ts";
import { envelopesInView, ledgerOf, viewInclude } from "../shared-view.ts";

const CHART_MONTHS = 12;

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
      const envelopes = await prisma.envelope.findMany({
        where: { userId },
        include: viewInclude,
        orderBy: { createdAt: "asc" },
      });
      const [{ ledgers, cdi }, suggestedGoal] = await Promise.all([
        loadLedgers(envelopesInView(envelopes)),
        envelopes.some(isEmergency)
          ? undefined
          : suggestedEmergencyGoal(userId),
      ]);

      return reply.status(200).send({
        // Only the caller's own parts: the rest is other people's money.
        ...serializeTotals(
          envelopes.map((envelope) => ledgerOf(ledgers, envelope)),
        ),
        envelopes: envelopes.map((envelope) =>
          serializeEnvelope(envelope, ledgers, cdi.annualPercent),
        ),
        months: monthlyTotals(envelopes, cdi, CHART_MONTHS).map(
          ({ month, total }) => ({ month, total: total / 100 }),
        ),
        suggestedEmergencyGoal: suggestedGoal,
      });
    },
  );
}

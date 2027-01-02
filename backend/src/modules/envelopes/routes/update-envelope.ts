import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { setEmergency } from "../emergency.ts";
import { currentLedger } from "../entries.ts";
import {
  envelopeArchived,
  envelopeNotEmpty,
  envelopeShared,
} from "../envelope-error.ts";
import { prepareLedger } from "../load-ledger.ts";
import {
  cdiUnavailableResponse,
  envelopeNameSchema,
  goalInputSchema,
  yieldInputSchema,
} from "../schemas.ts";
import { INVESTMENT_TO_DB } from "../serialize.ts";
import { assertManages, lockWithSharing, updateShared } from "../sharing.ts";
import { assertUsesBrl, changeRate } from "../yield.ts";

const bodySchema = z
  .object({
    name: envelopeNameSchema.optional(),
    goal: goalInputSchema
      .nullable()
      .optional()
      .describe("Replaces the whole goal. Null removes it."),
    yield: yieldInputSchema
      .nullable()
      .optional()
      .describe(
        "Applies from today on: what was already yielded stays. Null stops it.",
      ),
    availableFrom: z.iso.date().nullable().optional(),
    archived: z
      .boolean()
      .optional()
      .describe("Archiving the emergency envelope takes that mark off."),
    emergency: z
      .boolean()
      .optional()
      .describe(
        "Whether it's the caller's emergency envelope. True takes the mark off any other.",
      ),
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
        summary: "Change an envelope's settings, or archive it",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "`envelope_not_empty`: it can't be archived with money in it. `cdi_requires_brl`: the account uses another currency. `envelope_shared`: leave it before archiving it. `not_manager`: only the manager can change a shared envelope's name or goal. `envelope_archived`: an archived one can't be the emergency one.",
          ),
          503: cdiUnavailableResponse,
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { name, goal, archived, availableFrom, emergency } = request.body;
      const { yield: cdiYield } = request.body;
      const readLedger = archived ? await prepareLedger(userId, id) : undefined;

      await prisma.$transaction(async (tx) => {
        const { envelope, shared } = await lockWithSharing(tx, userId, id);
        const newGoal =
          goal === undefined
            ? undefined
            : {
                goalAmount: goal?.amount ?? null,
                goalDate: goal?.date ? new Date(goal.date) : null,
              };
        if (shared) {
          if (archived) throw envelopeShared();
          if (name !== undefined || newGoal) {
            assertManages(shared, userId);
            await updateShared(tx, shared, { name, goal: newGoal });
          }
        }
        if (readLedger) {
          const { total } = await currentLedger(tx, id, readLedger);
          if (total !== 0) throw envelopeNotEmpty();
        }
        if (emergency && (archived ?? envelope.archivedAt !== null)) {
          throw envelopeArchived();
        }
        // Also when reopening one, since the currency may have changed while
        // it was archived.
        const followsCdi =
          cdiYield === undefined
            ? archived === false && envelope.cdiPercent !== null
            : cdiYield !== null;
        if (followsCdi) await assertUsesBrl(tx, userId);
        if (cdiYield !== undefined) {
          await changeRate(tx, envelope, cdiYield?.cdiPercent ?? null);
        }

        await tx.envelope.update({
          where: { id },
          data: {
            // A shared one's are everyone's, and were changed above.
            ...(!shared && { name, ...newGoal }),
            ...(cdiYield !== undefined && {
              cdiPercent: cdiYield?.cdiPercent ?? null,
              // Undefined leaves it as it is: see the schema.
              investment: cdiYield
                ? INVESTMENT_TO_DB[cdiYield.investment]
                : undefined,
            }),
            ...(availableFrom !== undefined && {
              availableFrom: availableFrom ? new Date(availableFrom) : null,
            }),
            ...(archived !== undefined && {
              archivedAt: archived ? (envelope.archivedAt ?? new Date()) : null,
            }),
          },
        });
        if (archived || emergency !== undefined) {
          await setEmergency(tx, userId, id, emergency ?? false);
        }
        if (!shared && name !== undefined && name !== envelope.name) {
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

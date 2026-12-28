import { z } from "zod";
import {
  centsMoneySchema,
  errorResponseSchema,
  MAX_LABEL_LENGTH,
  pastOrTodayDateSchema,
  requiredText,
} from "../../http/schemas/common.ts";

export const envelopeNameSchema = requiredText(MAX_LABEL_LENGTH);

/** One object rather than two fields, so that a date without an amount can't be sent. */
export const goalInputSchema = z
  .object({
    amount: centsMoneySchema,
    date: z.iso.date().optional(),
  })
  .describe("What the user wants to have in the envelope, and by when.");

export const entryAmountSchema = centsMoneySchema.describe(
  "Always positive: the entry's kind says which way the money went.",
);

export const entryDateSchema = pastOrTodayDateSchema;

export const entryParamsSchema = z.object({
  id: z.uuid().describe("Envelope ID (UUID)."),
  entryId: z.uuid().describe("Entry ID (UUID)."),
});

export const insufficientFundsResponse = errorResponseSchema.describe(
  "`insufficient_funds`: the envelope would go below zero on some date. `envelope_too_large`: it would hold more than an amount can be.",
);

const totals = {
  total: z
    .number()
    .describe("What's there now: deposited − withdrawn + yielded."),
  deposited: z
    .number()
    .describe("Everything ever put in, starting amounts included."),
  withdrawn: z.number().describe("Everything ever taken out."),
  yielded: z
    .number()
    .describe("The sum of the adjustments. Negative if the money lost value."),
};

export const envelopeResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    ...totals,
    goal: z
      .object({ amount: z.number(), date: z.iso.date().optional() })
      .optional(),
    archived: z.boolean(),
  })
  .describe("An envelope: money the user has put away.");

z.globalRegistry.add(envelopeResponseSchema, { id: "Envelope" });

export const envelopesResponseSchema = z
  .object({
    ...totals,
    envelopes: z
      .array(envelopeResponseSchema)
      .describe("Oldest first, archived ones included."),
  })
  .describe("Every envelope, and their totals added up.");

export const envelopeEntryResponseSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(["starting", "deposit", "withdrawal", "adjustment"]),
    amount: z
      .number()
      .describe("Signed: what the entry does to the envelope's total."),
    date: z.iso.date(),
  })
  .describe("One line of an envelope's history.");

z.globalRegistry.add(envelopeEntryResponseSchema, { id: "EnvelopeEntry" });

export const envelopeDetailResponseSchema = envelopeResponseSchema
  .extend({
    entries: z.object({
      items: z.array(envelopeEntryResponseSchema).describe("Newest first."),
      total: z.number().int(),
    }),
  })
  .describe("An envelope with its history.");

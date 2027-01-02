import { z } from "zod";
import {
  centsMoneySchema,
  errorResponseSchema,
  MAX_CDI_PERCENT,
  MAX_LABEL_LENGTH,
  monthKeySchema,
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

const investmentSchema = z
  .enum(["cdb", "lci_lca"])
  .describe(
    "What the money is in, which decides the estimated tax. `cdb` also covers RDBs and the banks' own savings boxes.",
  );

export const yieldInputSchema = z
  .object({
    cdiPercent: z
      .number()
      .min(0.01)
      .max(MAX_CDI_PERCENT)
      .describe("How much of the CDI it yields, e.g. 102.5."),
    investment: investmentSchema,
  })
  .describe("Only for accounts in BRL.");

export const cdiUnavailableResponse = errorResponseSchema.describe(
  "`cdi_unavailable`: the rates this envelope needs couldn't be loaded from the Central Bank, so the amount can't be worked out.",
);

export const insufficientFundsResponse = errorResponseSchema.describe(
  "`insufficient_funds`: the envelope would go below zero on some date. `envelope_too_large`: it would hold more than an amount can be.",
);

const personSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  avatarUrl: z.url().nullable(),
});

/** What someone starts with, in a personal envelope or in their part of a shared one. */
export const newPartSchema = z.object({
  starting: z
    .object({ amount: entryAmountSchema, date: entryDateSchema })
    .optional()
    .describe(
      "What was already saved before using the app. Counts as deposited, but never came out of a month's balance, so no month is affected.",
    ),
  yield: yieldInputSchema
    .optional()
    .describe("Applies from the first deposit, however old it is."),
  availableFrom: z.iso.date().optional(),
});

export type NewPart = z.infer<typeof newPartSchema>;

export const envelopeInviteResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string().describe("The shared envelope's name."),
    invitedBy: personSchema,
  })
  .describe("An invitation to save together, waiting for the caller's answer.");

z.globalRegistry.add(envelopeInviteResponseSchema, { id: "EnvelopeInvite" });

const totals = {
  total: z
    .number()
    .describe(
      "What's there now, before taxes: deposited − withdrawn − taxed + yielded.",
    ),
  deposited: z
    .number()
    .describe("Everything ever put in, starting amounts included."),
  withdrawn: z
    .number()
    .describe("Everything ever taken out, as received by the user."),
  taxed: z.number().describe("Estimated taxes on what was taken out."),
  available: z
    .number()
    .describe(
      "What the user would receive by taking everything out now: the total minus estimated taxes.",
    ),
  yielded: z
    .number()
    .describe(
      "From the CDI, plus the adjustments. Negative if the money lost value.",
    ),
};

export const envelopeResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    ...totals,
    goal: z
      .object({ amount: z.number(), date: z.iso.date().optional() })
      .optional(),
    yield: yieldInputSchema
      .extend({
        annualPercent: z
          .number()
          .optional()
          .describe(
            "The CDI now, in percent per year. Missing when some of the rates the envelope needs couldn't be loaded: its amounts don't include all of the yield.",
          ),
      })
      .optional()
      .describe("Only present while it follows the CDI."),
    availableFrom: z.iso
      .date()
      .optional()
      .describe("When the bank allows a withdrawal. Never enforced."),
    archived: z.boolean(),
    emergency: z
      .boolean()
      .describe(
        "Whether it's the one the caller keeps for emergencies. At most one is, and never an archived one.",
      ),
    shared: z
      .object({
        isManager: z
          .boolean()
          .describe(
            "Whether the caller can change the name and goal, invite and remove people.",
          ),
        total: z.number().describe("Everyone's parts together, before taxes."),
        available: z.number().describe("The same, after estimated taxes."),
        members: z
          .array(
            z.object({
              user: personSchema,
              isMe: z.boolean(),
              isManager: z.boolean(),
              total: z.number(),
            }),
          )
          .describe("In the order they joined, the caller included."),
        invites: z
          .array(z.object({ id: z.uuid(), user: personSchema }))
          .describe("People who haven't answered yet."),
      })
      .optional()
      .describe(
        "Only present while it's shared. Everything outside it is about the caller's own part, except the name and the goal, which are everyone's.",
      ),
  })
  .describe("An envelope: money the user has put away.");

z.globalRegistry.add(envelopeResponseSchema, { id: "Envelope" });

export const envelopesResponseSchema = z
  .object({
    ...totals,
    envelopes: z
      .array(envelopeResponseSchema)
      .describe("Oldest first, archived ones included."),
    months: z
      .array(z.object({ month: monthKeySchema, total: z.number() }))
      .describe(
        "The total at the end of each of the last 12 months, oldest first. The last one is the current month, so far.",
      ),
    suggestedEmergencyGoal: z
      .number()
      .optional()
      .describe(
        "6 months of the caller's typical spending, as the goal of an emergency envelope. Only present while they don't have one, and with at least 3 months of spending to go by.",
      ),
  })
  .describe("Every envelope, and their totals added up.");

export const envelopeEntryResponseSchema = z
  .object({
    id: z
      .string()
      .describe("A UUID for what the user recorded, which can be changed."),
    kind: z
      .enum([
        "starting",
        "deposit",
        "withdrawal",
        "adjustment",
        "yield",
        "tax",
        "joined",
        "left",
      ])
      .describe(
        "`joined` and `left` are about other people in a shared envelope, and have no amount (0). `yield` (one per month) and `tax` (one per taxed withdrawal) are worked out, not recorded, so they can't be changed.",
      ),
    amount: z
      .number()
      .describe("Signed: what the entry does to the envelope's total."),
    date: z.iso.date(),
    person: personSchema
      .nullable()
      .optional()
      .describe(
        "In a shared envelope, whose line it is when it isn't the caller's. Null if they've deleted their account. Someone else's lines can't be changed.",
      ),
  })
  .describe("One line of an envelope's history.");

z.globalRegistry.add(envelopeEntryResponseSchema, { id: "EnvelopeEntry" });

export const envelopeDetailResponseSchema = envelopeResponseSchema
  .extend({
    entries: z.object({
      items: z.array(envelopeEntryResponseSchema).describe("Newest first."),
      total: z.number().int(),
    }),
    withdrawable: z
      .array(z.object({ net: z.number(), tax: z.number() }))
      .describe(
        "Every deposit still there, in the order they leave: what the user would receive for it now, and the tax on top. For estimating the tax of a withdrawal while it's being typed.",
      ),
    otherEmergency: z
      .string()
      .optional()
      .describe(
        "The name of the caller's emergency envelope when it's another one, which marking this one would replace.",
      ),
  })
  .describe("An envelope with its history.");

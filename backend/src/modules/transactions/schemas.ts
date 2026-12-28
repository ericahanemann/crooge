import { z } from "zod";
import {
  MAX_DESCRIPTION_LENGTH,
  MAX_ID_LENGTH,
  moneySchema,
  monthQuerySchema,
  requiredText,
} from "../../http/schemas/common.ts";
import {
  expenseShareResponseSchema,
  sharesInputSchema,
} from "../shared-expenses/schemas.ts";

export const transactionTimingSchema = z.enum([
  "oneTime",
  "installment",
  "recurring",
]);

/**
 * A single materialized transaction row. Installments and recurring series
 * are stored as one row per occurrence (sharing a hidden `groupId`, not
 * exposed in the API) rather than being projected virtually at read time —
 * see `backend/README.md` for why.
 */
export const transactionResponseSchema = z
  .object({
    id: z.uuid(),
    date: z.iso
      .date()
      .describe(
        "Local calendar date (YYYY-MM-DD), no time/timezone component.",
      ),
    category: z
      .string()
      .describe(
        "The id of one of the caller's categories (see GET /categories) — every category, seeded or user-created, is a real per-user row.",
      ),
    description: z.string(),
    amount: z
      .number()
      .describe(
        "Signed: positive for income, negative for expenses. For an envelope, what it does to the balance: negative for a deposit, positive for a withdrawal.",
      ),
    timing: transactionTimingSchema,
    installmentCurrent: z
      .number()
      .int()
      .optional()
      .describe(
        '1-based position within the installment series. Only present when timing is "installment".',
      ),
    installmentTotal: z
      .number()
      .int()
      .optional()
      .describe(
        'Total number of installments in the series. Only present when timing is "installment".',
      ),
    paymentMethod: z
      .enum(["debit_pix", "credit"])
      .optional()
      .describe("Expense only — absent for income."),
    creditCardId: z
      .uuid()
      .optional()
      .describe('Only present when paymentMethod is "credit".'),
    readOnly: z
      .boolean()
      .describe(
        "True for a row the app created as a side effect of something else (see `readOnlyReason`) rather than one the user filed directly, so PATCH/DELETE both 409 on it.",
      ),
    readOnlyReason: z
      .enum(["credit_card_bill", "shared_expense", "envelope"])
      .optional()
      .describe(
        "Only present when `readOnly`. `credit_card_bill`: materialized when a bill was paid or came due. `shared_expense`: the income or expense from paying a share, removed by undoing that payment. `envelope`: money put into or taken out of an envelope, changed through `/envelopes`.",
      ),
    shares: z
      .array(expenseShareResponseSchema)
      .optional()
      .describe(
        "What each friend owes for this expense. Only present when it's shared.",
      ),
  })
  .describe("A single transaction occurrence.");

z.globalRegistry.add(transactionResponseSchema, { id: "Transaction" });

/**
 * Partial update for `PATCH /transactions/:id`. What's actually accepted
 * depends on the target row, checked in the handler (not expressible at the
 * schema level since it depends on existing state):
 * - A one-time income or expense accepts every field here. `type`
 *   (income/expense) can never change — delete and recreate instead.
 * - An installment/recurring occurrence (any row with a series) only
 *   accepts `description`/`category` — sending `amount`/`date`/
 *   `paymentMethod`/`creditCardId` against one is a 409; changing those
 *   means deleting the series and creating a new one. An installment also
 *   accepts `shares`, which applies to it and the later ones; a recurring
 *   occurrence can't be shared (409).
 * - A row materialized from a credit card bill (`creditCardBillId` set)
 *   can't be edited at all (409), and neither can one created by paying a
 *   shared expense (`settledShareId` set) or moving money in or out of an
 *   envelope (`envelopeEntryId` set).
 */
export const updateTransactionBodySchema = z
  .object({
    description: requiredText(MAX_DESCRIPTION_LENGTH).optional(),
    amount: moneySchema
      .optional()
      .describe(
        "Always positive; sign stays implied by the transaction's existing type.",
      ),
    date: z.iso.date().optional(),
    category: requiredText(MAX_ID_LENGTH).optional(),
    paymentMethod: z
      .enum(["debit_pix", "credit"])
      .optional()
      .describe(
        'Expense only. Switching to "credit" requires a resolvable creditCardId (this request\'s, or the one already on the row); switching to "debit_pix" clears creditCardId.',
      ),
    creditCardId: z
      .uuid()
      .optional()
      .describe(
        'Expense only. Only meaningful when paymentMethod is "credit".',
      ),
    shares: sharesInputSchema
      .optional()
      .describe(
        "One-time and installment expenses only. The wanted set of unpaid shares: omit the field to leave them alone, omit a friend to drop theirs. " +
          "Entries equal to the current share change nothing, so a declined share is only resent if its amount changes. " +
          "On an installment, amounts are per installment and apply to it and the later unpaid ones.",
      ),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "at least one field is required",
  })
  .describe(
    "Partial update — every field is optional, but at least one is required.",
  );

export const listTransactionsQuerySchema = monthQuerySchema.extend({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z
    .string()
    .trim()
    .min(1)
    .max(200)
    .optional()
    .describe(
      "Case-insensitive substring match against the transaction's description.",
    ),
  category: z
    .string()
    .min(1)
    .optional()
    .describe("Exact category id. Omit for every category."),
});

/** One page of a month's transactions, newest first (mirrors `GET /credit-cards/:id/bills`' paging shape). */
export const transactionsPageResponseSchema = z
  .object({
    items: z.array(transactionResponseSchema),
    total: z
      .number()
      .int()
      .describe(
        "Total transactions matching the current month/search/category filter.",
      ),
    page: z.number().int(),
    pageSize: z.number().int(),
    categories: z
      .array(z.string())
      .describe(
        "Distinct category ids used by any transaction this month, ignoring the current search/category filter — for populating the filter dropdown.",
      ),
  })
  .describe("A page of a month's transactions.");

z.globalRegistry.add(transactionsPageResponseSchema, {
  id: "TransactionsPage",
});

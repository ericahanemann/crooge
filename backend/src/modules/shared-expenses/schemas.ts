import { z } from "zod";
import {
  MAX_ID_LENGTH,
  MAX_SHARES_PER_EXPENSE,
  moneySchema,
  requiredText,
} from "../../http/schemas/common.ts";

export const shareStatusSchema = z.enum(["pending", "declined", "paid"]);

export const SHARE_STATUS_TO_API = {
  PENDING: "pending",
  DECLINED: "declined",
  PAID: "paid",
} as const;

// A cent is the smallest amount the column can hold: anything lower would be
// stored as a debt of zero.
export const shareAmountSchema = moneySchema.min(0.01);

/** The `shares` field of `POST /transactions` and `PATCH /transactions/:id`. */
export const sharesInputSchema = z
  .array(
    z.object({
      friendId: z.uuid().describe("User id of an accepted friend."),
      amount: shareAmountSchema.describe("What this friend owes."),
    }),
  )
  .max(MAX_SHARES_PER_EXPENSE)
  .refine(
    (shares) => new Set(shares.map((s) => s.friendId)).size === shares.length,
    { message: "each friend can only appear once" },
  );

export type ShareInput = z.infer<typeof sharesInputSchema>[number];

const personSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  avatarUrl: z.url().nullable(),
});

/** A share as its owner sees it, nested in the expense it belongs to. */
export const expenseShareResponseSchema = z
  .object({
    id: z.uuid(),
    friend: personSchema,
    amount: z.number().describe("What this friend owes, always positive."),
    status: shareStatusSchema,
  })
  .describe("What one friend owes the caller for an expense.");

z.globalRegistry.add(expenseShareResponseSchema, { id: "ExpenseShare" });

/**
 * The browser sends its own calendar date, which can be ahead of the
 * server's (UTC) by up to a day. Beyond that it's a payment that hasn't
 * happened yet — and it would land in the other person's future months.
 */
export const paymentDateSchema = z.iso
  .date()
  .refine(
    (date) =>
      date <= new Date(Date.now() + 86_400_000).toISOString().slice(0, 10),
    { message: "can't be in the future" },
  );

export const expectedAmountSchema = shareAmountSchema.describe(
  "The share's amount as the caller saw it. Rejected with `share_amount_changed` if it's no longer that, so nobody settles a value they didn't agree to.",
);

export const friendCategorySchema = requiredText(MAX_ID_LENGTH).describe(
  "One of the caller's own expense categories.",
);

export const sharedExpenseResponseSchema = z
  .object({
    id: z.uuid(),
    user: personSchema.describe("The other person."),
    description: z.string(),
    date: z.iso.date().describe("The date of the expense."),
    totalAmount: z
      .number()
      .describe(
        "The whole expense (for an installment, that installment). Always positive.",
      ),
    amount: z
      .number()
      .describe("What the friend owes the owner. Always positive."),
    status: shareStatusSchema,
    installmentCurrent: z.number().int().optional(),
    installmentTotal: z.number().int().optional(),
    paidOn: z.iso.date().optional().describe("Only present when paid."),
    canUndo: z
      .boolean()
      .describe(
        "Whether the caller can undo the payment: the owner always, the friend only if they registered it.",
      ),
    friendExpense: z
      .enum(["suggested", "added", "dismissed"])
      .optional()
      .describe(
        "Only for the friend, on a share the owner marked as received: whether they've added the matching expense to their own account.",
      ),
  })
  .describe(
    "A share, from the caller's side. Never includes the owner's category or card, nor the other friends in the split.",
  );

z.globalRegistry.add(sharedExpenseResponseSchema, { id: "SharedExpense" });

export const sharedExpensesPageResponseSchema = z
  .object({
    items: z.array(sharedExpenseResponseSchema),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .describe("A page of shared expenses.");

z.globalRegistry.add(sharedExpensesPageResponseSchema, {
  id: "SharedExpensesPage",
});

export const sharedExpenseBalanceSchema = z
  .object({
    user: personSchema.describe("The other person."),
    owedByMe: z.number().describe("What the caller owes them that is due."),
    owedToMe: z.number().describe("What they owe the caller that is due."),
    unpaidCount: z
      .number()
      .int()
      .describe("Unpaid shares between the two, upcoming ones included."),
  })
  .describe("What the caller and one other person owe each other.");

z.globalRegistry.add(sharedExpenseBalanceSchema, {
  id: "SharedExpenseBalance",
});

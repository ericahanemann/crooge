import { z } from "zod";
import { monthKeySchema } from "../../http/schemas/common.ts";

export const creditCardBrandSchema = z.enum([
  "visa",
  "mastercard",
  "amex",
  "elo",
]);

export const creditCardSummaryResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    brand: creditCardBrandSchema,
    limit: z.number(),
    closingDay: z
      .number()
      .int()
      .describe("Day of month the billing cycle closes (1-28)."),
    dueDay: z
      .number()
      .int()
      .describe("Day of month the following month payment is due (1-28)."),
    available: z
      .number()
      .describe(
        "limit minus whatever's outstanding on the currently open billing cycle (0 once that cycle is paid off).",
      ),
    currentMonth: z
      .string()
      .describe('Cycle key ("YYYY-MM") of the currently open billing cycle.'),
  })
  .describe("A credit card, with its currently available credit.");

z.globalRegistry.add(creditCardSummaryResponseSchema, {
  id: "CreditCardSummary",
});

export const creditCardBillStatusSchema = z.enum([
  "paid",
  "overdue",
  "current",
  "future",
]);

/**
 * A billing cycle. `amount` is always computed from that cycle's
 * transactions rather than stored, so it can never drift out of sync — only
 * `status`/dates persist server-side (as a `CreditCardBill` row).
 */
export const creditCardBillResponseSchema = z
  .object({
    month: z.string().describe('Cycle key ("YYYY-MM").'),
    amount: z.number().describe("Sum of the cycle's transactions."),
    status: creditCardBillStatusSchema,
    closingDate: z.iso.date(),
    dueDate: z.iso.date(),
  })
  .describe("One billing cycle's statement.");

z.globalRegistry.add(creditCardBillResponseSchema, { id: "CreditCardBill" });

export const creditCardDetailResponseSchema = creditCardSummaryResponseSchema
  .extend({
    currentBill: creditCardBillResponseSchema,
    upcomingBillsCount: z
      .number()
      .int()
      .describe("Count of unpaid cycles after the current one."),
  })
  .describe("A credit card plus its currently open bill.");

z.globalRegistry.add(creditCardDetailResponseSchema, {
  id: "CreditCardDetail",
});

export const listCreditCardBillsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(60).default(12),
  // The current-bill page only shows the open cycle and the ones after it;
  // without this it had to page through up to 60 cycles of history (and
  // every transaction in them) just to discard the past ones.
  from: monthKeySchema
    .optional()
    .describe("Only cycles from this month on (inclusive)."),
});

/** One page of a card's bills, most recent cycle first (mirrors `GET /transactions`' newest-first convention). */
export const creditCardBillsPageResponseSchema = z
  .object({
    items: z.array(creditCardBillResponseSchema),
    total: z
      .number()
      .int()
      .describe(
        "Total bills the card has ever had (from `from` on, when given).",
      ),
    page: z.number().int(),
    pageSize: z.number().int(),
  })
  .describe("A page of a card's bills.");

z.globalRegistry.add(creditCardBillsPageResponseSchema, {
  id: "CreditCardBillsPage",
});

/**
 * One card's slice of `GET /credit-cards/due-bills`: the bill due in the
 * requested month and what's still owed after it — everything the Monthly
 * page's card tile shows, in one call instead of list → detail → bills.
 */
export const creditCardDueBillResponseSchema = z
  .object({
    card: z.object({
      id: z.uuid(),
      name: z.string(),
      brand: creditCardBrandSchema,
    }),
    bill: creditCardBillResponseSchema
      .nullable()
      .describe(
        "The bill whose due date falls in the requested month — the one that hits the account balance that month. Null if none is due then. The currently open cycle counts even before anything has created its bill row, matching `GET /credit-cards/:id`'s `currentBill`.",
      ),
    upcomingTotal: z
      .number()
      .describe(
        "Sum of every unpaid bill due after the requested month (not after today).",
      ),
  })
  .describe("A card's bill due in one month, plus its unpaid bills after it.");

z.globalRegistry.add(creditCardDueBillResponseSchema, {
  id: "CreditCardDueBill",
});

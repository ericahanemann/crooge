import { z } from "zod";
import { monthKeySchema } from "../../http/schemas/common.ts";

export const commitmentsResponseSchema = z
  .object({
    hasExpenses: z
      .boolean()
      .describe("Whether the caller ever recorded an expense."),
    months: z
      .array(
        z.object({
          month: monthKeySchema,
          total: z.number(),
          recurring: z
            .number()
            .describe("Recurring expenses that aren't charged to a card."),
          cardBills: z
            .number()
            .describe(
              "Bills due this month, or already paid in it. Includes the installments and recurring expenses charged to a card.",
            ),
          installments: z
            .number()
            .describe("Installments that aren't charged to a card."),
        }),
      )
      .describe("The current month and the 5 after it, in order."),
    typicalIncome: z
      .number()
      .optional()
      .describe(
        "Median of the last 6 months' income, without what friends paid back. Left out with fewer than 3 months of it.",
      ),
    release: z
      .object({
        month: monthKeySchema.describe("The first month without it."),
        amount: z.number().describe("What that frees per month."),
        descriptions: z
          .array(z.string())
          .describe("What was paid off, the most expensive first."),
      })
      .optional()
      .describe(
        "The next time something bought in installments is paid off. Left out if nothing is, in the months shown.",
      ),
  })
  .describe(
    "How much of each of the next months is already spoken for, in full amounts, whatever friends owe.",
  );

z.globalRegistry.add(commitmentsResponseSchema, { id: "Commitments" });

const cardTermSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  dueDate: z.iso.date(),
  daysToPay: z.number().int(),
});

export const insightsResponseSchema = z
  .object({
    emergencyFund: z
      .object({
        available: z
          .number()
          .describe("After taxes. Only the caller's part, if it's shared."),
        goal: z.number().optional(),
        typicalSpending: z
          .number()
          .optional()
          .describe(
            "What a typical month costs the caller. Left out without enough history.",
          ),
      })
      .optional()
      .describe("Left out if no envelope is marked as the emergency one."),
    bestCard: z
      .object({
        cards: z
          .array(cardTermSchema)
          .describe("What buying today gives on each card, longest first."),
        next: z
          .object({
            name: z.string(),
            from: z.iso.date(),
            daysToPay: z.number().int(),
          })
          .describe("When, and for which card, the answer changes."),
      })
      .optional()
      .describe(
        "Cards with little credit left are skipped. With a single one to choose from, only present when its bill is about to close.",
      ),
    offUsual: z
      .array(
        z.object({
          category: z.string().describe("Category id."),
          amount: z.number().describe("Spent this month, so far."),
          usual: z.number().describe("Usually spent by this day."),
        }),
      )
      .describe(
        "Up to 3 categories, the furthest from the usual first. Empty in the first week of the month and without enough history.",
      ),
    recurring: z
      .array(
        z.object({
          id: z.uuid(),
          description: z.string(),
          yearlyCost: z.number(),
          nextDate: z.iso
            .date()
            .optional()
            .describe("Only for what is charged once a year."),
        }),
      )
      .describe("Every active recurring expense, the most expensive first."),
    monthYield: z
      .object({
        amount: z.number(),
        covers: z
          .array(z.string())
          .describe("Up to 2 monthly recurring expenses it would pay for."),
      })
      .optional()
      .describe(
        "What the caller's envelopes made this month. Left out unless they made something.",
      ),
    smallPurchases: z
      .object({
        count: z.number().int(),
        total: z.number(),
        limit: z
          .number()
          .describe(
            "Each one cost less than this. Worked out from the caller's own purchases.",
          ),
        usual: z.number().describe("Usually spent on them by this day."),
      })
      .optional()
      .describe("Left out unless they add up to more than usual."),
  })
  .describe(
    "What the dashboard's cards show. Spending only counts the caller's own part of shared expenses.",
  );

z.globalRegistry.add(insightsResponseSchema, { id: "Insights" });

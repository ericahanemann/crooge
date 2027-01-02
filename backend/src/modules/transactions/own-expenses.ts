import type { TransactionTiming } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import { toCents } from "../shared-expenses/split.ts";
import { materializeRecurringOccurrences } from "./materialize-recurring-occurrences.ts";

/** An expense as it counts for the user's habits. */
export interface OwnExpense {
  /** "YYYY-MM-DD", the day it was made. */
  date: string;
  /** Only the user's part, never zero. */
  cents: number;
  category: string;
  timing: TransactionTiming;
}

/**
 * What the user spent in `[start, end)` (whole months), to compare months
 * with each other.
 *
 * Not the same as the month's "spent" (`GET /transactions/summary`), which
 * follows the money in the account. This is about habits, so:
 * - a card purchase counts on the day it was made, and the bill that pays
 *   for it doesn't;
 * - a shared expense only counts for the user's own part, whether or not the
 *   friends have paid theirs. One they declined is the user's again.
 *
 * Money put into envelopes isn't spent.
 */
export async function ownExpenses(
  userId: string,
  start: Date,
  end: Date,
): Promise<OwnExpense[]> {
  await materializeRecurringOccurrences(userId, start, end);

  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      type: "EXPENSE",
      creditCardBillId: null,
      envelopeEntryId: null,
      date: { gte: start, lt: end },
    },
    select: {
      date: true,
      amount: true,
      category: true,
      timing: true,
      shares: {
        where: { status: { not: "DECLINED" } },
        select: { amount: true },
      },
    },
  });

  return rows
    .map(({ date, amount, shares, ...row }) => ({
      ...row,
      date: date.toISOString().slice(0, 10),
      cents: shares.reduce(
        (cents, share) => cents - toCents(share.amount),
        toCents(amount),
      ),
    }))
    .filter(({ cents }) => cents > 0);
}

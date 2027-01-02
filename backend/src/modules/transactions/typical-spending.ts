import { prisma } from "../../lib/prisma.ts";
import { toCents } from "../shared-expenses/split.ts";
import { materializeRecurringOccurrences } from "./materialize-recurring-occurrences.ts";
import { monthRange } from "./month-range.ts";

/** How many past months say what's typical. */
const MONTHS = 6;
/** With fewer than this, one unusual month would pass for a habit. */
const MIN_MONTHS = 3;

/**
 * The middle value, which a single very expensive month doesn't move, unlike
 * the average. Months without anything are left out: nobody spends nothing,
 * so the app wasn't being used. Undefined when there's too little to go by.
 */
export function typicalOf(monthlyCents: number[]): number | undefined {
  const sorted = monthlyCents
    .filter((cents) => cents > 0)
    .sort((a, b) => a - b);
  if (sorted.length < MIN_MONTHS) return undefined;
  const upper = Math.floor(sorted.length / 2);
  const lower = Math.ceil(sorted.length / 2) - 1;
  return Math.round(((sorted[lower] ?? 0) + (sorted[upper] ?? 0)) / 2);
}

/**
 * What the user spends in a typical month, in cents, going by the last
 * `MONTHS` whole ones. Undefined without enough history.
 *
 * Not the same as the month's "spent" (`GET /transactions/summary`), which
 * follows the money in the account. This is about habits, so:
 * - a card purchase counts on the day it was made, and the bill that pays
 *   for it doesn't;
 * - a shared expense only counts for the user's own part, whether or not the
 *   friends have paid theirs. One they declined is the user's again.
 *
 * Money put into envelopes isn't spent.
 *
 * @param currentMonth - "YYYY-MM", left out since it isn't over
 */
export async function typicalSpending(
  userId: string,
  currentMonth: string,
): Promise<number | undefined> {
  const { start: end } = monthRange(currentMonth);
  const start = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - MONTHS, 1),
  );
  await materializeRecurringOccurrences(userId, start, end);

  const expenses = await prisma.transaction.findMany({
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
      shares: {
        where: { status: { not: "DECLINED" } },
        select: { amount: true },
      },
    },
  });

  const byMonth = new Map<string, number>();
  for (const { date, amount, shares } of expenses) {
    const month = date.toISOString().slice(0, 7);
    const own = shares.reduce(
      (cents, share) => cents - toCents(share.amount),
      toCents(amount),
    );
    byMonth.set(month, (byMonth.get(month) ?? 0) + own);
  }
  return typicalOf([...byMonth.values()]);
}

import type { RecurringFrequency } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import { isoDate } from "../envelopes/calendar.ts";
import { toCents } from "../shared-expenses/split.ts";
import { occurrenceInRange } from "../transactions/generate-occurrences.ts";

export interface ActiveSeries {
  id: string;
  description: string;
  cents: number;
  frequency: RecurringFrequency;
  startDate: Date;
}

export interface YearlyCost {
  id: string;
  description: string;
  yearlyCents: number;
  /** When it's charged next, "YYYY-MM-DD". Only for what comes once a year, which is easy to forget. */
  nextDate?: string;
}

/** What each recurring expense costs in a year, the most expensive first. */
export function yearlyCosts(
  series: ActiveSeries[],
  today: string,
): YearlyCost[] {
  return series
    .map(({ id, description, cents, frequency, startDate }) =>
      frequency === "MONTHLY"
        ? { id, description, yearlyCents: cents * 12 }
        : {
            id,
            description,
            yearlyCents: cents,
            nextDate: nextYearly(startDate, today),
          },
    )
    .sort((a, b) => b.yearlyCents - a.yearlyCents);
}

function nextYearly(startDate: Date, today: string): string {
  const from = new Date(today);
  const until = new Date(from);
  until.setUTCFullYear(from.getUTCFullYear() + 1);
  const date = occurrenceInRange(startDate, "ANNUAL", from, until);
  // None within a year: it hasn't started yet.
  return isoDate(date ?? startDate);
}

/** More names than this don't fit in a sentence. */
const MAX_COVERED = 2;

/**
 * Which monthly expenses an amount pays for, by name, going from the most
 * expensive down. Those that come once a year are left out: nobody thinks of
 * what they cost a month.
 */
export function coveredBy(cents: number, series: ActiveSeries[]): string[] {
  const covered: string[] = [];
  let left = cents;
  for (const expense of series.toSorted((a, b) => b.cents - a.cents)) {
    if (covered.length === MAX_COVERED) break;
    if (expense.frequency !== "MONTHLY" || expense.cents > left) continue;
    covered.push(expense.description);
    left -= expense.cents;
  }
  return covered;
}

/** The ones that weren't cancelled. Recurring expenses can't be shared, so they're all the user's. */
export async function activeSeries(userId: string): Promise<ActiveSeries[]> {
  const rows = await prisma.recurringSeries.findMany({
    where: { userId, endDate: null },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(({ id, description, amount, frequency, startDate }) => ({
    id,
    description,
    cents: toCents(amount),
    frequency,
    startDate,
  }));
}

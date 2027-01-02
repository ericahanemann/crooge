import { shiftCycleMonth } from "../credit-cards/billing-cycle.ts";
import { monthRange } from "./month-range.ts";
import { type OwnExpense, ownExpenses } from "./own-expenses.ts";

/** How many past months say what's typical. */
export const HISTORY_MONTHS = 6;
/** With fewer than this, one unusual month would pass for a habit. */
export const MIN_MONTHS = 3;

/** The middle value, which a single very expensive month doesn't move, unlike the average. Zero without any. */
export function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const upper = Math.floor(sorted.length / 2);
  const lower = Math.ceil(sorted.length / 2) - 1;
  return Math.round(((sorted[lower] ?? 0) + (sorted[upper] ?? 0)) / 2);
}

/**
 * The median of each month's total. Months without anything are left out:
 * nobody spends nothing, so the app wasn't being used. Undefined when
 * there's too little to go by.
 */
export function typicalOf(monthlyCents: number[]): number | undefined {
  const used = monthlyCents.filter((cents) => cents > 0);
  return used.length < MIN_MONTHS ? undefined : median(used);
}

/** Adds up amounts by the month of their date, by "YYYY-MM". */
export function centsByMonth(
  rows: { date: string; cents: number }[],
): Map<string, number> {
  const byMonth = new Map<string, number>();
  for (const { date, cents } of rows) {
    const month = date.slice(0, 7);
    byMonth.set(month, (byMonth.get(month) ?? 0) + cents);
  }
  return byMonth;
}

/** The whole months before `currentMonth` ("YYYY-MM") that say what's typical. */
export function historyRange(currentMonth: string): { start: Date; end: Date } {
  return {
    start: monthRange(shiftCycleMonth(currentMonth, -HISTORY_MONTHS)).start,
    end: monthRange(currentMonth).start,
  };
}

/** What a typical month of these expenses adds up to, in cents. Undefined without enough of them. */
export function typicalMonth(expenses: OwnExpense[]): number | undefined {
  return typicalOf([...centsByMonth(expenses).values()]);
}

/**
 * What the user spends in a typical month, in cents (see `ownExpenses` for
 * what counts). Undefined without enough history.
 *
 * @param currentMonth - "YYYY-MM", left out since it isn't over
 */
export async function typicalSpending(
  userId: string,
  currentMonth: string,
): Promise<number | undefined> {
  const { start, end } = historyRange(currentMonth);
  return typicalMonth(await ownExpenses(userId, start, end));
}

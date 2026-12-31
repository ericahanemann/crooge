import type { MonthlySummary } from "@/lib/types";

/**
 * What's left to spend this month, before dividing it into days: income
 * minus the user's savings goal (`savingsRate`, a whole percent) minus what
 * was already spent.
 *
 * Money put into envelopes doesn't lower it: the savings goal already sets
 * that money aside, so it would count twice. Money taken out raises it,
 * since it was taken out to be used, but only what exceeds this month's
 * deposits: putting R$100 away and taking it back changes nothing.
 */
export function remainingBudget(
  { income, spent, saved, withdrawn }: MonthlySummary,
  savingsRate: number,
): number {
  const fromSavings = Math.max(withdrawn - saved, 0);
  return income * (1 - savingsRate / 100) + fromSavings - spent;
}

/**
 * How many days `month` ("YYYY-MM") still has for spending, which is what the
 * daily limit divides the remaining budget by: today included in the current
 * month, all of them in a future one. `null` for a month that's over, where
 * there's nothing left to limit.
 */
export function daysLeftIn(month: string, today: Date): number | null {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  const ahead =
    (year - today.getFullYear()) * 12 + (mon - 1 - today.getMonth());
  if (ahead < 0) return null;
  const daysInMonth = new Date(year, mon, 0).getDate();
  return ahead > 0 ? daysInMonth : daysInMonth - today.getDate() + 1;
}

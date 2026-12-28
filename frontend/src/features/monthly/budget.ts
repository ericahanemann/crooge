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

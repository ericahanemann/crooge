import { getProfile } from "@/features/auth/queries";
import { BalanceCard } from "./balance-card";
import { getMonthlySummary } from "./queries";
import { SpendingCard } from "./spending-card";

/**
 * fetches the monthly summary and renders the balance + spending bento tiles
 * side by side
 *
 * renders outside any `<Suspense>`, with the page's header: the balance is
 * the page's largest element (see the Monthly page)
 * */
export async function MonthlySummaryCards({ month }: { month: string }) {
  const [summary, profile] = await Promise.all([
    getMonthlySummary(month),
    getProfile(),
  ]);
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <BalanceCard summary={summary} currency={profile.currency} />
      <SpendingCard
        month={month}
        summary={summary}
        savingsRate={profile.savingsRate}
        currency={profile.currency}
      />
    </div>
  );
}

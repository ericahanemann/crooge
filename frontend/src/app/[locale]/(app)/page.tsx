import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { getProfile } from "@/features/auth/queries";
import { AlreadySpokenFor } from "@/features/dashboard/already-spoken-for";
import { FirstExpense } from "@/features/dashboard/first-expense";
import { InsightsSection } from "@/features/dashboard/insights-section";
import { InsightsSkeleton } from "@/features/dashboard/insights-skeleton";
import { LoadError } from "@/features/dashboard/load-error";
import { getCommitments, getInsights } from "@/features/dashboard/queries";
import { PageHeader } from "@/features/shell/page-header";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("dashboard");

/**
 * The headline is the page's largest element, so it comes in the first HTML,
 * and the cards stream in after it. Same trade-off as the monthly page, which
 * explains it, and the same reason not to have a `loading.tsx`.
 */
export default async function DashboardPage() {
  // Both start now. The cards are only awaited further down, and if signing in
  // again is needed, the headline finds out too: this keeps the second
  // redirect from counting as an error nobody handled.
  const insights = getInsights();
  insights.catch(() => {});
  const [t, commitments, { currency }] = await Promise.all([
    getTranslations("dashboard"),
    getCommitments(),
    getProfile(),
  ]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7 space-y-5">
        {commitments ? (
          <>
            {commitments.hasExpenses ? (
              <AlreadySpokenFor commitments={commitments} currency={currency} />
            ) : (
              <FirstExpense />
            )}
            <Suspense
              // Someone new most likely has no cards, so nothing to hold the place of.
              fallback={commitments.hasExpenses ? <InsightsSkeleton /> : null}
            >
              <InsightsSection data={insights} />
            </Suspense>
          </>
        ) : (
          <LoadError />
        )}
      </div>
    </div>
  );
}

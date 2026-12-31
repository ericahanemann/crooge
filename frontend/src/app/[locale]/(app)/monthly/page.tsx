import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { CreditCardSection } from "@/features/monthly/credit-card-section";
import { CreditCardSectionSkeleton } from "@/features/monthly/credit-card-section-skeleton";
import { MonthNav } from "@/features/monthly/month-nav";
import { MonthlySummaryCards } from "@/features/monthly/monthly-summary-cards";
import { TransactionsList } from "@/features/monthly/transactions-list";
import { PageHeader } from "@/features/shell/page-header";
import { TransactionsSkeleton } from "@/features/transactions/transactions-skeleton";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("monthly");

interface MonthlyPageProps {
  searchParams: Promise<{
    month?: string;
    q?: string;
    category?: string;
    pageSize?: string;
  }>;
}

/**
 * reference implementation of the app's RSC streaming pattern:
 * the page itself only resolves `currentMonth` from the `?month=` param (fast,
 * synchronous) and renders `PageHeader` immediately
 *
 * `CreditCardSection` and `TransactionsList` fetch their own data and stream
 * in behind their own `<Suspense>` skeletons, so slow sections don't block
 * fast ones
 *
 * `MonthlySummaryCards` is the exception: the balance is the page's largest
 * element, so it comes with the header in the first HTML, at the cost of one
 * backend call before the first byte. React shows a boundary that resolves
 * after the first paint no sooner than 300ms later, so behind `<Suspense>`
 * the balance painted late whenever its data lost a race of a few
 * milliseconds. For the same reason this route has no `loading.tsx`: it would
 * put the whole page behind a boundary. Navigating here waits for that call
 * instead of showing a loading screen
 */
export default async function MonthlyPage({ searchParams }: MonthlyPageProps) {
  const [
    { month: monthParam, q, category, pageSize: pageSizeParam },
    locale,
    t,
  ] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("monthly"),
  ]);

  // only "YYYY-MM" with a valid month (01–12) is accepted; anything else (missing,
  // malformed, out-of-range) silently falls back to the current month rather than
  // erroring — `MonthNav` never has to handle a bad state
  const isValidMonth =
    monthParam !== undefined && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(monthParam);
  const targetDate = isValidMonth
    ? new Date(`${monthParam}-01T12:00:00`)
    : new Date();
  const currentMonth = `${targetDate.getFullYear()}-${String(targetDate.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7 space-y-5">
        <MonthNav currentMonth={currentMonth} locale={locale} />
        <MonthlySummaryCards month={currentMonth} />
        <Suspense fallback={<CreditCardSectionSkeleton />}>
          <CreditCardSection month={currentMonth} />
        </Suspense>
        <Suspense fallback={<TransactionsSkeleton />}>
          <TransactionsList
            month={currentMonth}
            search={q}
            category={category}
            pageSize={pageSizeParam ? Number(pageSizeParam) : undefined}
          />
        </Suspense>
      </div>
    </div>
  );
}

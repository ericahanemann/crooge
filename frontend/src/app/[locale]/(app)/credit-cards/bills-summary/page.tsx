import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { BillChartCard } from "@/features/credit-cards/bills/bill-chart-card";
import { ChartCardSkeleton } from "@/features/credit-cards/bills/chart-card-skeleton";
import { CreditCardTransactionsList } from "@/features/credit-cards/bills/credit-card-transactions-list";
import { CardSelector } from "@/features/credit-cards/cards/card-selector";
import { getCreditCard, getCreditCards } from "@/features/credit-cards/queries";
import { PageHeader } from "@/features/shell/page-header";
import { TransactionsSkeleton } from "@/features/transactions/transactions-skeleton";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("statementsSummary");

interface BillsSummaryPageProps {
  searchParams: Promise<{ card?: string; month?: string }>;
}

const SECTIONS_CLASS = "flex-1 overflow-auto p-4 sm:p-7 space-y-5";

/**
 * bills summary page: `BillsChart` is the primary way `selectedMonth` changes — clicking a bar updates `?month=`, which this page re-reads on the next render
 *
 * same RSC streaming pattern as the monthly page: the page resolves only
 * cheap inputs and renders its header right away. Resolving the card and
 * month needs the card list (and, with `?month=`, the card's bills), so that
 * happens inside `BillsSummarySections`, behind the sections' skeletons.
 * Awaiting it here instead held the whole page on the route-level
 * "LOADING..." fallback until those requests came back
 */
export default async function BillsSummaryPage({
  searchParams,
}: BillsSummaryPageProps) {
  const [{ card: rawCard, month: rawMonth }, locale, t] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("creditCards"),
  ]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("summaryTitle")} />
      <Suspense
        fallback={
          <div className={SECTIONS_CLASS}>
            <Skeleton className="h-11 w-48 rounded-lg" />
            <ChartCardSkeleton />
            <TransactionsSkeleton />
          </div>
        }
      >
        <BillsSummarySections
          rawCard={rawCard}
          rawMonth={rawMonth}
          locale={locale}
        />
      </Suspense>
    </div>
  );
}

/**
 * resolves `?card=` (first card as fallback) and `?month=` (current cycle as
 * fallback), then the chart and the transactions stream independently behind
 * their own skeletons
 *
 * renders a "no cards yet" message if the user has no card
 */
async function BillsSummarySections({
  rawCard,
  rawMonth,
  locale,
}: {
  rawCard: string | undefined;
  rawMonth: string | undefined;
  locale: string;
}) {
  // Start the requested card's detail alongside the card list instead of
  // after it: the list only validates `?card=` (and supplies the first-card
  // fallback), so when the param is present (card switches and chart clicks
  // both set it) the two requests overlap. `getCreditCard` is `cache()`d, so
  // `BillChartCard` reuses this same promise. A stale or foreign id
  // 404s into `null` and is never used; the no-op `catch` only keeps a
  // backend failure on an unused promise from surfacing as an unhandled
  // rejection (wherever it *is* awaited, it still throws).
  const requestedCard = rawCard ? getCreditCard(rawCard) : null;
  requestedCard?.catch(() => {});

  const cards = await getCreditCards();
  const matched = cards.find((c) => c.id === rawCard) ?? cards[0];

  if (!matched) {
    const t = await getTranslations("creditCards");
    return (
      <div className="flex-1 overflow-auto p-4 sm:p-7 flex items-center justify-center">
        <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
          {t("noCards")}
        </span>
      </div>
    );
  }

  const selectedCard = matched.id;

  // falls back to the current month if `?month=` is missing or doesn't match any
  // known bill (covers both an absent param and a stale/tampered one). Only a
  // present `?month=` needs the bill list to check against; without one, the
  // month comes straight from the card summary and nothing waits on the detail.
  let selectedMonth = matched.currentMonth;
  if (rawMonth) {
    const card = await (selectedCard === rawCard
      ? requestedCard
      : getCreditCard(selectedCard));
    if (card?.bills.some((b) => b.month === rawMonth)) selectedMonth = rawMonth;
  }

  return (
    <div className={SECTIONS_CLASS}>
      <CardSelector
        cards={cards.map(({ id, name }) => ({ id, name }))}
        selectedCard={selectedCard}
        selectedMonth={selectedMonth}
      />
      <Suspense fallback={<ChartCardSkeleton />}>
        <BillChartCard
          cardId={selectedCard}
          selectedMonth={selectedMonth}
          locale={locale}
        />
      </Suspense>
      <Suspense fallback={<TransactionsSkeleton />}>
        <CreditCardTransactionsList
          cardId={selectedCard}
          month={selectedMonth}
          locale={locale}
        />
      </Suspense>
    </div>
  );
}

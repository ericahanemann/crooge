import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PageHeader } from "@/components/common/page-header";
import { TransactionsSkeleton } from "@/components/common/transactions-skeleton";
import { CardSelector } from "@/components/credit-card/card-selector";
import { ChartCardSkeleton } from "@/components/credit-card/chart-card-skeleton";
import { CreditCardTransactionsList } from "@/components/credit-card/credit-card-transactions-list";
import { StatementChartCard } from "@/components/credit-card/statement-chart-card";
import { getCreditCard, getCreditCards } from "@/lib/data";

interface BillsSummaryPageProps {
  searchParams: Promise<{ card?: string; month?: string }>;
}

/**
 * bills summary page: `BillsChart` is the primary way `selectedMonth` changes — clicking a bar updates `?month=`, which this page re-reads on the next render
 *
 * renders a "no cards yet" message if the user has no card (no "add a card" flow exists yet)
 */
export default async function BillsSummaryPage({
  searchParams,
}: BillsSummaryPageProps) {
  const [{ card: rawCard, month: rawMonth }, locale, t] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("creditCards"),
  ]);

  // Start the requested card's detail alongside the card list instead of
  // after it: the list only validates `?card=` (and supplies the first-card
  // fallback), so when the param is present (card switches and chart clicks
  // both set it) the two requests overlap. `getCreditCard` is `cache()`d, so
  // `StatementChartCard` reuses this same promise. A stale or foreign id
  // 404s into `null` and is never used; the no-op `catch` only keeps a
  // backend failure on an unused promise from surfacing as an unhandled
  // rejection (wherever it *is* awaited, it still throws).
  const requestedCard = rawCard ? getCreditCard(rawCard) : null;
  requestedCard?.catch(() => {});

  const cards = await getCreditCards();
  const matched = cards.find((c) => c.id === rawCard) ?? cards[0];

  if (!matched) {
    return (
      <div className="flex flex-col flex-1 overflow-hidden">
        <PageHeader title={t("summaryTitle")} />
        <div className="flex-1 overflow-auto p-4 sm:p-7 flex items-center justify-center">
          <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
            {t("noCards")}
          </span>
        </div>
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
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("summaryTitle")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7 space-y-5">
        <CardSelector
          cards={cards.map(({ id, name }) => ({ id, name }))}
          selectedCard={selectedCard}
          selectedMonth={selectedMonth}
        />
        <Suspense fallback={<ChartCardSkeleton />}>
          <StatementChartCard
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
    </div>
  );
}

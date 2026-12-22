import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { BillCardsSection } from "@/features/credit-cards/bills/bill-cards-section";
import { BillCardsSkeleton } from "@/features/credit-cards/bills/bill-cards-skeleton";
import { CreditCardTransactionsList } from "@/features/credit-cards/bills/credit-card-transactions-list";
import { AddCreditCardDialog } from "@/features/credit-cards/cards/add-credit-card-dialog";
import { CardHeaderSection } from "@/features/credit-cards/cards/card-header-section";
import { CardShowcaseSkeleton } from "@/features/credit-cards/cards/card-showcase-skeleton";
import { getCreditCards } from "@/features/credit-cards/queries";
import { PageHeader } from "@/features/shell/page-header";
import { TransactionsSkeleton } from "@/features/transactions/transactions-skeleton";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("currentStatement");

interface CurrentBillPageProps {
  searchParams: Promise<{ card?: string }>;
}

const SECTIONS_CLASS = "flex-1 overflow-auto p-4 sm:p-7 space-y-5";

/**
 * same RSC streaming pattern as the monthly page: the page resolves only
 * cheap inputs and renders its header right away. Picking the selected card
 * needs the card list, so that happens inside `CurrentBillSections`, behind
 * the sections' own skeletons. Awaiting it here instead held the whole page
 * on the route-level "LOADING..." fallback until the list came back
 */
export default async function CurrentBillPage({
  searchParams,
}: CurrentBillPageProps) {
  const [{ card: rawCard }, locale, t] = await Promise.all([
    searchParams,
    getLocale(),
    getTranslations("creditCards"),
  ]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("currentStatement")} />
      <Suspense
        fallback={
          <div className={SECTIONS_CLASS}>
            <CardShowcaseSkeleton />
            <BillCardsSkeleton />
            <TransactionsSkeleton />
          </div>
        }
      >
        <CurrentBillSections rawCard={rawCard} locale={locale} />
      </Suspense>
    </div>
  );
}

/**
 * resolves `?card=` against the card list (first card as fallback), then
 * each of the three sections fetches and streams independently behind its
 * own skeleton
 *
 * renders a "no cards yet" message and the add-card dialog if the user has no card
 */
async function CurrentBillSections({
  rawCard,
  locale,
}: {
  rawCard: string | undefined;
  locale: string;
}) {
  const cards = await getCreditCards();
  const matched = cards.find((c) => c.id === rawCard) ?? cards[0];

  if (!matched) {
    const t = await getTranslations("creditCards");
    return (
      <div className="flex-1 overflow-auto p-4 sm:p-7 flex flex-col items-center justify-center gap-5">
        <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
          {t("noCards")}
        </span>
        <AddCreditCardDialog />
      </div>
    );
  }

  return (
    <div className={SECTIONS_CLASS}>
      <Suspense fallback={<CardShowcaseSkeleton />}>
        <CardHeaderSection
          selectedCardId={matched.id}
          currentMonth={matched.currentMonth}
          locale={locale}
        />
      </Suspense>
      <Suspense fallback={<BillCardsSkeleton />}>
        <BillCardsSection
          cardId={matched.id}
          currentMonth={matched.currentMonth}
          locale={locale}
        />
      </Suspense>
      <Suspense fallback={<TransactionsSkeleton />}>
        <CreditCardTransactionsList
          cardId={matched.id}
          month={matched.currentMonth}
          locale={locale}
        />
      </Suspense>
    </div>
  );
}

import { getCreditCard } from "@/features/credit-cards/queries";
import { CurrentBillCard } from "./current-bill-card";
import { NextBillsCard } from "./next-bills-card";

interface BillCardsSectionProps {
  cardId: string;
  /** the card's open cycle: bills before it are never shown here, so they aren't fetched */
  currentMonth: string;
  locale: string;
}

/**
 * fetches the card and renders `CurrentBillCard` + `NextBillsCard` side by side
 *
 * renders nothing if the card has no bill row for the current cycle yet — e.g. a brand-new card with no
 * transactions, since a bill row is only created once a transaction lands in that cycle
 */
export async function BillCardsSection({
  cardId,
  currentMonth,
  locale,
}: BillCardsSectionProps) {
  const card = await getCreditCard(cardId, currentMonth);
  const currentBill = card?.bills.find((b) => b.status === "current");
  const futureBills = card?.bills.filter((b) => b.status === "future") ?? [];

  if (!card || !currentBill) return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
      <CurrentBillCard cardId={cardId} bill={currentBill} locale={locale} />
      <NextBillsCard
        cardId={cardId}
        available={card.available}
        futureBills={futureBills}
      />
    </div>
  );
}

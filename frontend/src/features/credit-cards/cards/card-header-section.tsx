import { getCreditCard, getCreditCards } from "@/features/credit-cards/queries";
import { CardShowcase } from "./card-showcase";

interface CardHeaderSectionProps {
  selectedCardId: string;
  /** the card's open cycle: only that bill is shown here, so no history is fetched */
  currentMonth: string;
  locale: string;
}

/**
 * fetches the selected credit card and renders `CardShowcase`
 *
 * renders nothing if the user has no card yet (no "add a card" flow exists yet)
 */
export async function CardHeaderSection({
  selectedCardId,
  currentMonth,
  locale,
}: CardHeaderSectionProps) {
  // same arguments as `BillCardsSection`, so `cache()` shares one fetch
  const [card, cards] = await Promise.all([
    getCreditCard(selectedCardId, currentMonth),
    getCreditCards(),
  ]);

  if (!card) return null;

  return (
    <CardShowcase
      card={card}
      cards={cards}
      selectedCard={selectedCardId}
      locale={locale}
      selectedMonth={card.currentMonth}
    />
  );
}

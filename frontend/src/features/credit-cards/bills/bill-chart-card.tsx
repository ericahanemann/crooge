import { getTranslations } from "next-intl/server";
import { getProfile } from "@/features/auth/queries";
import { getCreditCard } from "@/features/credit-cards/queries";
import { toIntlLocale } from "@/lib/format";
import { AddCardExpenseDialog } from "./add-card-expense-dialog";
import { BillsChart } from "./bills-chart";
import { PayEarlyDialog } from "./pay-early-dialog";

interface BillChartCardProps {
  cardId: string;
  selectedMonth: string;
  locale: string;
}

/**
 * bills summary page's main tile: month header + action button (varies by the selected bill's status — "add transaction" for the current or an overdue bill, "antecipar" for a future one, neither for a paid one) + `BillsChart`
 *
 * `selectedMonth` drives both the header label and which action shows; falls back to the current bill if it doesn't match any bill (e.g. a stale/invalid `?month=` param)
 */
export async function BillChartCard({
  cardId,
  selectedMonth,
  locale,
}: BillChartCardProps) {
  const [t, card, profile] = await Promise.all([
    getTranslations("creditCards"),
    getCreditCard(cardId),
    getProfile(),
  ]);
  if (!card) return null;

  const bills = card.bills;
  const selectedBill =
    bills.find((b) => b.month === selectedMonth) ??
    bills.find((b) => b.status === "current");

  if (!selectedBill) return null;

  const [year, mon] = selectedMonth.split("-").map(Number) as [number, number];
  const formattedMonth = new Date(year, mon - 1, 1)
    .toLocaleString(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    })
    .toUpperCase();

  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-karantina text-2xl tracking-wide text-foreground uppercase">
          {formattedMonth}
        </h2>
        {(selectedBill.status === "current" ||
          selectedBill.status === "overdue") && (
          <AddCardExpenseDialog
            cardId={cardId}
            billMonth={selectedBill.month}
            defaultMode="pay"
            compact
            triggerLabel={t("addTransaction")}
          />
        )}
        {selectedBill.status === "future" && (
          <PayEarlyDialog
            cardId={cardId}
            futureBills={[selectedBill]}
            compact
          />
        )}
      </div>
      <BillsChart
        cardId={cardId}
        bills={bills}
        selectedMonth={selectedMonth}
        locale={locale}
        currency={profile.currency}
      />
    </div>
  );
}

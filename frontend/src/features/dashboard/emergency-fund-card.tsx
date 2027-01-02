import { LifeBuoy } from "lucide-react";
import { useTranslations } from "next-intl";
import { GoalBar } from "@/features/savings/goal-bar";
import { fmtCurrency } from "@/lib/format";
import type { Insights } from "@/lib/types";
import { Figure, InsightCard } from "./insight-card";

/** How long the emergency envelope would last, or what's in it while nobody knows what a month costs. */
export function EmergencyFundCard({
  fund: { available, goal, typicalSpending },
  currency,
}: {
  fund: NonNullable<Insights["emergencyFund"]>;
  currency: string;
}) {
  const t = useTranslations("dashboard.emergencyFund");
  const amount = fmtCurrency(available, currency);
  // Rounded down: it shouldn't promise a day that isn't there.
  // Multiplied first, or 8.70 at 3 a month would come out as 2.8.
  const months =
    typicalSpending && Math.floor((available * 10) / typicalSpending) / 10;
  const isInMonths = months !== undefined;

  return (
    <InsightCard
      icon={LifeBuoy}
      title={t("title")}
      hint={
        typicalSpending
          ? t("hint", { amount: fmtCurrency(typicalSpending, currency) })
          : t("hintWithoutHistory")
      }
    >
      <Figure note={isInMonths && !goal ? amount : undefined}>
        {isInMonths ? t("months", { months }) : amount}
      </Figure>
      {goal && (
        <GoalBar
          available={available}
          goal={{ amount: goal }}
          currency={currency}
          caption={isInMonths ? amount : undefined}
        />
      )}
    </InsightCard>
  );
}

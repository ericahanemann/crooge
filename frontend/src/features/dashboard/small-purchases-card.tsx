import { Coffee } from "lucide-react";
import { useTranslations } from "next-intl";
import { fmtCurrency } from "@/lib/format";
import type { Insights } from "@/lib/types";
import { Figure, InsightCard } from "./insight-card";

/** What this month's small purchases add up to. */
export function SmallPurchasesCard({
  smallPurchases: { count, total, limit, usual },
  currency,
}: {
  smallPurchases: NonNullable<Insights["smallPurchases"]>;
  currency: string;
}) {
  const t = useTranslations("dashboard.smallPurchases");
  return (
    <InsightCard
      icon={Coffee}
      title={t("title")}
      hint={t("hint", {
        limit: fmtCurrency(limit, currency),
        usual: fmtCurrency(usual, currency),
      })}
    >
      <Figure note={t("count", { count })}>
        {fmtCurrency(total, currency)}
      </Figure>
    </InsightCard>
  );
}

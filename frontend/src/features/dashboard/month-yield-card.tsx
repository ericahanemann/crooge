import { BedDouble } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { fmtCurrency } from "@/lib/format";
import type { Insights } from "@/lib/types";
import { Figure, InsightCard } from "./insight-card";

/** What the envelopes made this month, and the recurring expenses that pays for. */
export function MonthYieldCard({
  monthYield: { amount, covers },
  currency,
}: {
  monthYield: NonNullable<Insights["monthYield"]>;
  currency: string;
}) {
  const t = useTranslations("dashboard.monthYield");
  const format = useFormatter();
  return (
    <InsightCard icon={BedDouble} title={t("title")} hint={t("hint")}>
      <Figure
        className="text-highlight"
        note={
          covers.length > 0
            ? t("covers", { items: format.list(covers) })
            : undefined
        }
      >
        {fmtCurrency(amount, currency)}
      </Figure>
    </InsightCard>
  );
}

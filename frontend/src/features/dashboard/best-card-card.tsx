import { CreditCard } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { Insights } from "@/lib/types";
import { shortDate } from "./dates";
import { Figure, InsightCard } from "./insight-card";

/** The rest are further and further from being the answer. */
const MAX_OTHERS = 3;

/** Which card to buy with today, or that it's worth waiting, with a single one. */
export function BestCardCard({
  bestCard: { cards, next },
}: {
  bestCard: NonNullable<Insights["bestCard"]>;
}) {
  const t = useTranslations("dashboard.bestCard");
  const locale = useLocale();
  const [best, ...others] = cards;
  if (!best) return null;
  const dates = {
    due: shortDate(best.dueDate, locale),
    from: shortDate(next.from, locale),
    days: next.daysToPay,
  };

  if (others.length === 0) {
    return (
      <InsightCard
        icon={CreditCard}
        title={t("title")}
        hint={t("waitHint", dates)}
      >
        <Figure note={t("waitFor", { name: best.name })}>
          {t("waitUntil", { date: dates.from })}
        </Figure>
      </InsightCard>
    );
  }
  return (
    <InsightCard
      icon={CreditCard}
      title={t("title")}
      hint={t("hint", { ...dates, name: next.name })}
    >
      <Figure note={t("daysToPay", { days: best.daysToPay })}>
        {best.name}
      </Figure>
      <div className="h-px bg-border" />
      <ul className="space-y-2 font-sans text-sm">
        {others.slice(0, MAX_OTHERS).map(({ id, name, daysToPay }) => (
          <li key={id} className="flex justify-between gap-3">
            <span className="truncate text-muted-foreground">{name}</span>
            <span className="shrink-0 font-semibold">
              {t("days", { days: daysToPay })}
            </span>
          </li>
        ))}
      </ul>
    </InsightCard>
  );
}

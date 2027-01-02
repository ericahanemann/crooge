import { CalendarClock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Hinted } from "@/components/hinted";
import { fmtCurrency } from "@/lib/format";
import type { Insights } from "@/lib/types";
import { shortDate } from "./dates";
import { ExpandableList } from "./expandable-list";
import { InsightCard } from "./insight-card";

const SHOWN = 5;

/** What each recurring expense costs in a year, and all of them together. */
export function RecurringCard({
  recurring,
  currency,
}: {
  recurring: Insights["recurring"];
  currency: string;
}) {
  const t = useTranslations("dashboard.recurring");
  const rows = recurring.map((expense) => (
    <RecurringRow key={expense.id} expense={expense} currency={currency} />
  ));
  const cents = recurring.reduce(
    (sum, { yearlyCost }) => sum + Math.round(yearlyCost * 100),
    0,
  );

  return (
    <InsightCard
      icon={CalendarClock}
      title={t("title")}
      total={fmtCurrency(cents / 100, currency)}
    >
      <ExpandableList
        rest={rows.slice(SHOWN)}
        showAll={t("showAll", { count: rows.length })}
        showLess={t("showLess")}
      >
        {rows.slice(0, SHOWN)}
      </ExpandableList>
    </InsightCard>
  );
}

function RecurringRow({
  expense: { description, yearlyCost, nextDate },
  currency,
}: {
  expense: Insights["recurring"][number];
  currency: string;
}) {
  const t = useTranslations("dashboard.recurring");
  const locale = useLocale();
  const row = "flex h-11 items-center justify-between gap-3";
  const cost = (
    <span className="shrink-0 font-semibold">
      {fmtCurrency(yearlyCost, currency)}
    </span>
  );

  if (!nextDate) {
    return (
      <li className={row}>
        <span className="truncate">{description}</span>
        {cost}
      </li>
    );
  }
  const date = shortDate(nextDate, locale);
  return (
    <li>
      <Hinted
        label={description}
        hint={t("annualHint", { date })}
        className={`${row} rounded-md`}
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="truncate">{description}</span>
          <span className="inline-flex h-5 shrink-0 items-center rounded-full bg-highlight/10 px-2 text-xs text-highlight uppercase">
            {date}
          </span>
        </span>
        {cost}
      </Hinted>
    </li>
  );
}

import { useLocale, useTranslations } from "next-intl";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type { EnvelopeGoal } from "@/lib/types";
import { goalProgress } from "./goal-progress";

interface GoalBarProps {
  /** After taxes, so that 100% means it can really be paid for. */
  available: number;
  goal: EnvelopeGoal;
  currency: string;
  /** At the end of the line, instead of the goal's amount. */
  caption?: string;
  /** Adds what the date means: how much to save a month, or that it passed. */
  detailed?: boolean;
}

/** How far an envelope is from its goal. */
export function GoalBar({
  available,
  goal,
  currency,
  caption,
  detailed,
}: GoalBarProps) {
  const t = useTranslations("savings");
  const locale = useLocale();
  const { percent, reached, monthly, missed } = goalProgress(available, goal);
  const amount = fmtCurrency(goal.amount, currency);
  const date =
    goal.date &&
    parseLocalDate(goal.date).toLocaleDateString(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    });

  return (
    <div className="flex flex-col gap-1.5 font-sans text-sm text-muted-foreground">
      <div
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={t("goalPercent", { percent })}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-highlight"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="flex flex-wrap justify-between gap-x-3">
        <span>
          {reached ? t("goalReached") : t("goalPercent", { percent })}
        </span>
        <span>{caption ?? t("goalOf", { amount })}</span>
      </div>
      {detailed && date && !reached && (
        <p>
          {missed || monthly === undefined
            ? t("goalMissed", { date })
            : t("goalMonthly", {
                amount: fmtCurrency(monthly, currency),
                date,
              })}
        </p>
      )}
    </div>
  );
}

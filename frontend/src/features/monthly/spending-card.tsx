import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { AddExpenseDialog } from "@/features/transactions/add-expense-dialog";
import { fmtCurrency } from "@/lib/format";
import type { MonthlySummary } from "@/lib/types";
import { daysLeftIn, remainingBudget } from "./budget";

interface SpendingCardProps {
  /** "YYYY-MM": the month the page is showing. */
  month: string;
  summary: MonthlySummary;
  /** Whole percent (0-100) of income set aside before spending — 0 (the default) makes `budget === income`, today's original behavior. */
  savingsRate: number;
  currency: string;
}

/**
 * "cost" half of the monthly page's top bento row — spent this month +
 * daily limit + Add Expense CTA
 *
 * `dailyLimit` = remaining budget (`remainingBudget`) ÷ the days the month on
 * screen still has (`daysLeftIn`). A month that's over has no limit, so its
 * card ends at what was spent. Floors at 0 once the budget is exhausted
 * rather than going negative
 */
export async function SpendingCard({
  month,
  summary,
  savingsRate,
  currency,
}: SpendingCardProps) {
  const t = await getTranslations("monthly");

  const daysLeft = daysLeftIn(month, new Date());
  const remaining = remainingBudget(summary, savingsRate);
  const dailyLimit =
    daysLeft === null ? null : Math.max(remaining, 0) / daysLeft;

  return (
    <div className="bg-card border border-border rounded-xl p-5 flex flex-col gap-3.5">
      <div>
        <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
          {t("spentThisMonth")}
        </p>
        <BigAmount
          amount={fmtCurrency(summary.spent, currency)}
          className="mt-1"
        />
      </div>
      {dailyLimit !== null && (
        <>
          <div className="h-px bg-border" />
          <div className="flex items-baseline justify-between">
            <p className="font-sans text-sm text-muted-foreground uppercase">
              {t("dailyLimit")}
            </p>
            <div className="flex items-baseline gap-1.5">
              <p className="font-sans text-xl font-semibold text-foreground">
                {fmtCurrency(dailyLimit, currency)}
              </p>
              <span className="font-sans text-sm text-muted-foreground uppercase">
                {t("perDay")}
              </span>
            </div>
          </div>
          {savingsRate > 0 && (
            <p className="font-sans text-xs text-muted-foreground">
              {t("savingGoal", { rate: savingsRate })}
            </p>
          )}
        </>
      )}
      <div className="mt-auto">
        <AddExpenseDialog />
      </div>
    </div>
  );
}

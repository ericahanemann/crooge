import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { AddExpenseDialog } from "@/features/transactions/add-expense-dialog";
import { fmtCurrency } from "@/lib/format";
import type { MonthlySummary } from "@/lib/types";
import { remainingBudget } from "./budget";

interface SpendingCardProps {
  summary: MonthlySummary;
  /** Whole percent (0-100) of income set aside before spending — 0 (the default) makes `budget === income`, today's original behavior. */
  savingsRate: number;
  currency: string;
}

/**
 * "cost" half of the monthly page's top bento row — spent this month +
 * daily limit + Add Expense CTA
 *
 * `dailyLimit` = remaining budget (`remainingBudget`) ÷ days left in the
 * *current calendar month* — always today's month, not whatever month the
 * page is viewing via `MonthNav`. floors at 0 once the budget is exhausted
 * rather than going negative
 */
export async function SpendingCard({
  summary,
  savingsRate,
  currency,
}: SpendingCardProps) {
  const t = await getTranslations("monthly");

  const today = new Date();
  const daysInMonth = new Date(
    today.getFullYear(),
    today.getMonth() + 1,
    0,
  ).getDate();
  const daysLeft = Math.max(daysInMonth - today.getDate() + 1, 1);
  const remaining = remainingBudget(summary, savingsRate);
  const dailyLimit = remaining > 0 ? remaining / daysLeft : 0;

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
      <div className="mt-auto">
        <AddExpenseDialog />
      </div>
    </div>
  );
}

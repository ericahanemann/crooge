import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { AddIncomeDialog } from "@/features/transactions/add-income-dialog";
import { Link } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import type { MonthlySummary } from "@/lib/types";

interface BalanceCardProps {
  summary: MonthlySummary;
  currency: string;
}

/**
 * "asset" half of the monthly page's top bento row
 *
 * money that went into or came out of envelopes gets a line only in the
 * months it happened, and leads to the savings page, the only place where it
 * can be changed
 */
export async function BalanceCard({
  summary: { balance, income, saved, withdrawn },
  currency,
}: BalanceCardProps) {
  const t = await getTranslations("monthly");
  const savings = [
    { label: t("savedThisMonth"), amount: saved },
    { label: t("fromSavings"), amount: withdrawn },
  ].filter(({ amount }) => amount > 0);

  return (
    <div className="bg-card border border-highlight/20 rounded-xl p-5 flex flex-col gap-3.5">
      <div>
        <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
          {t("balance")}
        </p>
        <BigAmount
          amount={`${balance < 0 ? "-" : ""}${fmtCurrency(balance, currency)}`}
          className="mt-1 text-highlight"
        />
      </div>
      <div className="h-px bg-border" />
      <div>
        <div className="flex items-baseline justify-between">
          <p className="font-sans text-sm text-muted-foreground uppercase">
            {t("incomeThisMonth")}
          </p>
          <p className="font-sans text-xl font-semibold text-highlight">
            {fmtCurrency(income, currency)}
          </p>
        </div>
        {savings.map(({ label, amount }) => (
          <Link
            key={label}
            href="/savings"
            className="flex items-baseline justify-between rounded outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 group cursor-pointer"
          >
            <span className="font-sans text-sm text-muted-foreground uppercase underline decoration-border underline-offset-4 group-hover:text-foreground transition-colors">
              {label}
            </span>
            <span className="font-sans text-xl font-semibold text-foreground">
              {fmtCurrency(amount, currency)}
            </span>
          </Link>
        ))}
      </div>
      <div className="mt-auto">
        <AddIncomeDialog />
      </div>
    </div>
  );
}

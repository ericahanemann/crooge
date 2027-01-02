import { TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { Hinted } from "@/components/hinted";
import { resolveCategory } from "@/features/categories/categories";
import { fmtCurrency } from "@/lib/format";
import type { Category, Insights } from "@/lib/types";
import { cn } from "@/lib/utils";
import { InsightCard } from "./insight-card";

/** The categories with much more, or much less, than usual. */
export function OffUsualCard({
  offUsual,
  categories,
  currency,
}: {
  offUsual: Insights["offUsual"];
  categories: Category[];
  currency: string;
}) {
  const t = useTranslations("dashboard.offUsual");
  const tCommon = useTranslations("dialogs.common");

  return (
    <InsightCard icon={TrendingUp} title={t("title")} hint={t("hint")}>
      <ul className="space-y-2.5">
        {offUsual.map(({ category, amount, usual }) => {
          const { label } = resolveCategory(category, categories, {
            unknown: tCommon("unknownCategory"),
            creditCardBill: tCommon("creditCardBillCategory"),
            sharedExpenseRepayment: tCommon("sharedExpenseRepaymentCategory"),
            envelope: tCommon("envelopeCategory"),
          });
          const isLess = amount < usual;
          return (
            <li key={category}>
              <Hinted
                label={label}
                hint={t("categoryHint", {
                  amount: fmtCurrency(amount, currency),
                  usual: fmtCurrency(usual, currency),
                })}
                className="flex items-center justify-between gap-3 rounded-md"
              >
                <span className="truncate font-karantina text-2xl tracking-wide uppercase">
                  {label}
                </span>
                <span
                  className={cn(
                    "shrink-0 font-sans font-semibold",
                    isLess && "text-highlight",
                  )}
                >
                  {isLess ? "-" : "+"}
                  {fmtCurrency(amount - usual, currency)}
                </span>
              </Hinted>
            </li>
          );
        })}
      </ul>
    </InsightCard>
  );
}

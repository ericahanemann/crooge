import { useLocale, useTranslations } from "next-intl";
import { fitAmount } from "@/components/big-amount";
import { Hinted } from "@/components/hinted";
import { fmtCurrency } from "@/lib/format";
import type { Commitments } from "@/lib/types";
import { cn } from "@/lib/utils";
import { monthName } from "./dates";

/**
 * One bar per month, out of what the user typically earns. A month that takes
 * more than that fills its bar, and the percentage says the rest. Without a
 * typical income there's nothing to fill, so the bars are only compared with
 * each other, like the other charts' (`MonthBars`).
 *
 * Narrow columns have no room for the amounts, which are in the hints then.
 */
export function CommitmentBars({
  months,
  typicalIncome,
  currency,
}: Pick<Commitments, "months" | "typicalIncome"> & { currency: string }) {
  const t = useTranslations("dashboard.spokenFor");
  const locale = useLocale();
  const full = typicalIncome ?? Math.max(...months.map(({ total }) => total));

  return (
    <ol className="flex gap-2 @xl:gap-4">
      {months.map(({ month, total }, index) => {
        const amount = fmtCurrency(total, currency);
        const share = full > 0 ? total / full : 0;
        return (
          <li key={month} className="min-w-0 flex-1">
            <Hinted
              role="img"
              label={`${monthName(month, locale)}: ${amount}`}
              hint={
                <>
                  <span className="block font-semibold @xl:hidden">
                    {amount}
                  </span>
                  {typicalIncome &&
                    t("barHint", {
                      percent: Math.round(share * 100),
                      income: fmtCurrency(typicalIncome, currency),
                    })}
                </>
              }
              align={barAlign(index, months.length)}
              className="rounded-md"
              hintClassName={cn(!typicalIncome && "@xl:hidden")}
            >
              <div
                className={cn(
                  "flex h-35 items-end overflow-hidden @4xl:h-43",
                  typicalIncome && "rounded-md bg-muted",
                )}
              >
                <div
                  className={cn(
                    "w-full bg-highlight",
                    // The month that's still changing, like in the other charts.
                    index > 0 && "opacity-45",
                    !typicalIncome && "rounded-t-[4px]",
                  )}
                  style={{ height: `${Math.min(share, 1) * 100}%` }}
                />
              </div>
              <p className="mt-1.5 text-center font-sans text-xs text-muted-foreground uppercase">
                {monthName(month, locale, "short")}
              </p>
              <div className="@container hidden @xl:block">
                <p
                  className="text-center font-sans text-sm leading-5 font-semibold whitespace-nowrap"
                  style={{ fontSize: fitAmount(amount, "0.875rem") }}
                >
                  {amount}
                </p>
              </div>
            </Hinted>
          </li>
        );
      })}
    </ol>
  );
}

/** A hint is wider than a bar, so the ones at the ends open towards the middle. */
function barAlign(index: number, count: number) {
  if (index < count / 3) return "start";
  return index < (count * 2) / 3 ? "center" : "end";
}

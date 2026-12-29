import { useTranslations } from "next-intl";
import { fmtCurrency } from "@/lib/format";
import type { EnvelopeTotals } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Where a total comes from. Lines that are zero are left out, except the first. */
export function TotalsBreakdown({
  totals,
  currency,
}: {
  totals: EnvelopeTotals;
  currency: string;
}) {
  const t = useTranslations("savings");
  const { deposited, withdrawn, yielded, taxed } = totals;
  // A new envelope, or none at all.
  if (deposited === 0 && yielded === 0) return null;

  const signed = (amount: number) =>
    `${amount < 0 ? "-" : "+"}${fmtCurrency(amount, currency)}`;

  const lines = [
    {
      label: t("deposited"),
      value: fmtCurrency(deposited, currency),
      highlight: false,
    },
    withdrawn !== 0 && {
      label: t("withdrawn"),
      value: signed(-withdrawn),
      highlight: false,
    },
    // What the money earned is the good news, so it gets the accent.
    yielded !== 0 && {
      label: t("yielded"),
      value: signed(yielded),
      highlight: yielded > 0,
    },
    taxed !== 0 && {
      label: t("taxed"),
      value: signed(-taxed),
      highlight: false,
    },
  ].filter((line) => line !== false);

  return (
    <dl className="flex flex-wrap gap-x-5 gap-y-1 font-sans text-sm">
      {lines.map(({ label, value, highlight }) => (
        <div key={label} className="flex gap-1.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className={cn("font-semibold", highlight && "text-highlight")}>
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

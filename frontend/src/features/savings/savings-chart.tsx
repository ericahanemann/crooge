import { useLocale, useTranslations } from "next-intl";
import { MonthBars } from "@/components/month-bars";
import type { EnvelopesOverview } from "@/lib/types";

/**
 * How the user's savings have grown, month by month. Left out until there
 * are two months to compare: a single bar only repeats the total above it.
 */
export function SavingsChart({
  months,
  currency,
}: {
  months: EnvelopesOverview["months"];
  currency: string;
}) {
  const t = useTranslations("savings");
  const locale = useLocale();
  if (months.filter(({ total }) => total > 0).length < 2) return null;
  const current = months.at(-1)?.month;

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-karantina text-2xl tracking-wide uppercase">
        {t("chart.title")}
      </h2>
      <p className="mb-3 font-sans text-sm text-muted-foreground">
        {t("chart.description")}
      </p>
      <MonthBars
        bars={months.map(({ month, total }) => ({
          month,
          amount: total,
          // Dimmed like the bills chart: this month is the one that's still
          // changing.
          fill:
            month === current
              ? "var(--highlight)"
              : "color-mix(in oklch, var(--highlight) 45%, transparent)",
        }))}
        locale={locale}
        currency={currency}
        tooltipOnTap
        renderBar={(_bar, { children, ...props }) => (
          // biome-ignore lint/a11y/noNoninteractiveTabindex: focus is what shows a bar's amount without a mouse, by keyboard or with a tap
          <div role="img" tabIndex={0} {...props}>
            {children}
          </div>
        )}
      />
    </section>
  );
}

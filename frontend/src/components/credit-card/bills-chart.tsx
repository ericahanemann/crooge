import { Link } from "@/i18n/navigation";
import { fmtCurrency, toIntlLocale } from "@/lib/format";
import type { CreditCardBill } from "@/lib/types";
import { cn } from "@/lib/utils";

interface BillsChartProps {
  cardId: string;
  bills: CreditCardBill[];
  selectedMonth: string;
  locale: string;
  currency: string;
}

function monthDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  return new Date(year, mon - 1, 1);
}

function monthLabel(month: string, locale: string): string {
  return monthDate(month)
    .toLocaleString(toIntlLocale(locale), { month: "short" })
    .toUpperCase();
}

/** bar color: full highlight for the selected month, dimmed highlight for other unpaid bills (current/overdue/future), dimmed gray for paid (past) ones. Exported for a direct unit test of the mapping. */
export function barFill(bill: CreditCardBill, selectedMonth: string): string {
  if (bill.month === selectedMonth) return "var(--highlight)";
  if (
    bill.status === "current" ||
    bill.status === "overdue" ||
    bill.status === "future"
  ) {
    return "color-mix(in oklch, var(--highlight) 28%, transparent)";
  }
  return "color-mix(in oklch, var(--muted-foreground) 35%, transparent)";
}

/** Width one x-axis label needs, gap included. An 11px uppercase short month is at most ~30px ("SEPT." in pt-BR). */
export const LABEL_SLOT_PX = 36;

/**
 * Tailwind's container sizes (`--container-*`), smallest first. The class
 * strings are spelled out in full because Tailwind only generates classes it
 * finds literally in the source.
 */
const CONTAINER_BREAKPOINTS = [
  { px: 256, className: "hidden @3xs:block" },
  { px: 288, className: "hidden @2xs:block" },
  { px: 320, className: "hidden @xs:block" },
  { px: 384, className: "hidden @sm:block" },
  { px: 448, className: "hidden @md:block" },
  { px: 512, className: "hidden @lg:block" },
  { px: 576, className: "hidden @xl:block" },
  { px: 672, className: "hidden @2xl:block" },
  { px: 768, className: "hidden @3xl:block" },
  { px: 896, className: "hidden @4xl:block" },
  { px: 1024, className: "hidden @5xl:block" },
  { px: 1152, className: "hidden @6xl:block" },
  { px: 1280, className: "hidden @7xl:block" },
] as const;

/**
 * Narrowest chart width (px) at which the label of bar `index` (of `count`)
 * shows without crowding its neighbours. This chart renders on the server, so
 * it can't measure itself the way a charting library does; container queries
 * do the thinning in CSS instead.
 *
 * Labels are counted from the latest bill backwards (it is always labelled)
 * and kept at every `stride`-th bar, where `stride` is the smallest power of
 * two that leaves `LABEL_SLOT_PX` per label. Powers of two make visibility
 * monotonic: a label shown at stride 4 is also shown at strides 2 and 1, so
 * each label needs one threshold width, not a set of them.
 */
export function xAxisLabelMinWidth(index: number, count: number): number {
  const fromEnd = count - 1 - index;
  if (fromEnd === 0) return 0;
  // Largest power of two dividing `fromEnd`: the widest stride that keeps it.
  const stride = fromEnd & -fromEnd;
  return (count * LABEL_SLOT_PX) / stride;
}

function xAxisLabelClass(index: number, count: number): string {
  const minWidth = xAxisLabelMinWidth(index, count);
  if (minWidth === 0) return "";
  // Wider than the widest breakpoint: no realistic chart is that wide.
  return (
    CONTAINER_BREAKPOINTS.find((b) => b.px >= minWidth)?.className ?? "hidden"
  );
}

/** Keeps a hover tooltip on the first and last bars from spilling out of the card sideways. */
function tooltipAnchorClass(index: number, count: number): string {
  const position = (index + 0.5) / count;
  if (position < 0.2) return "left-0";
  if (position > 0.8) return "right-0";
  return "left-1/2 -translate-x-1/2";
}

/**
 * Bar chart of the card's bills, oldest first. Clicking a bar sets `?month=`
 * (and keeps `?card=`: without it the page falls back to the user's first
 * card), which is how the page picks `selectedMonth`. It's the only month
 * picker on the bills summary page.
 *
 * Plain server-rendered markup, not a charting library: every bar is a
 * `Link`, the tooltip is CSS hover/focus, and the x-axis thins its labels
 * with container queries. recharts made up ~40% of this page's JavaScript
 * and measured the chart on load (a forced reflow), for 13-ish bars and a
 * tooltip. Links also make the bars keyboard-reachable.
 */
export function BillsChart({
  cardId,
  bills,
  selectedMonth,
  locale,
  currency,
}: BillsChartProps) {
  const intlLocale = toIntlLocale(locale);
  const maxAmount = Math.max(0, ...bills.map((b) => b.amount));

  return (
    <div className="@container bg-card border border-border rounded-xl p-5">
      <ol className="flex h-[180px] pt-2">
        {bills.map((bill, index) => {
          // A credit balance can make a bill negative; it draws as empty,
          // never as a bar below the axis.
          const heightPct =
            maxAmount > 0 ? (Math.max(bill.amount, 0) / maxAmount) * 100 : 0;
          const amount = fmtCurrency(bill.amount, currency);
          const label = monthLabel(bill.month, locale);
          const selected = bill.month === selectedMonth;
          return (
            <li key={bill.month} className="flex min-w-0 flex-1">
              <Link
                href={{
                  pathname: "/credit-cards/bills-summary",
                  query: { card: cardId, month: bill.month },
                }}
                scroll={false}
                // A dynamic page per bar: prefetching all of them on load
                // would cost one server render each for a click on one.
                prefetch={false}
                aria-label={`${monthDate(bill.month).toLocaleString(intlLocale, { month: "long", year: "numeric" })}: ${amount}`}
                aria-current={selected ? "true" : undefined}
                className="group flex flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-highlight/50"
              >
                <span className="relative flex flex-1 items-end px-[10%]">
                  <span
                    className="w-full rounded-t-[4px] transition-colors"
                    style={{
                      height: `${heightPct}%`,
                      backgroundColor: barFill(bill, selectedMonth),
                    }}
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-border bg-card px-3 py-2 shadow-md opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                      tooltipAnchorClass(index, bills.length),
                    )}
                    style={{ bottom: `calc(${heightPct}% + 6px)` }}
                  >
                    <span className="block font-sans text-xs text-muted-foreground uppercase mb-0.5">
                      {label}
                    </span>
                    <span className="block font-sans text-sm font-semibold text-foreground">
                      {amount}
                    </span>
                  </span>
                </span>
                <span
                  aria-hidden
                  className="flex h-[30px] items-start justify-center pt-1.5"
                >
                  <span
                    className={cn(
                      "whitespace-nowrap font-sans text-[11px] text-muted-foreground",
                      xAxisLabelClass(index, bills.length),
                    )}
                  >
                    {label}
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

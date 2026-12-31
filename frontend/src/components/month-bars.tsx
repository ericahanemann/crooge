import type { ReactNode } from "react";
import { fmtCurrency, toIntlLocale } from "@/lib/format";
import { cn } from "@/lib/utils";

/** One bar, already decided what it means and where it leads. */
export interface MonthBar {
  /** "YYYY-MM" */
  month: string;
  amount: number;
  /** CSS color. */
  fill: string;
}

/** What each bar is wrapped in, which is what gets hover and focus. */
export interface MonthBarWrapperProps {
  /** "January 2026: R$1.000,00" */
  "aria-label": string;
  className: string;
  children: ReactNode;
}

interface MonthBarsProps<T extends MonthBar> {
  /** Oldest first. */
  bars: T[];
  locale: string;
  currency: string;
  /** A link to the month, or a plain focusable element. */
  renderBar: (bar: T, props: MonthBarWrapperProps) => ReactNode;
  /** For bars that lead nowhere, so a tap can show the amount. On a link, the tooltip would stay open after following it. */
  tooltipOnTap?: boolean;
}

function monthDate(month: string): Date {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  return new Date(year, mon - 1, 1);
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
 * One bar per month, from zero, with its amount in a tooltip on hover and
 * focus. Shared by the bills and the savings charts, which only differ in
 * the colors and in whether a bar leads somewhere.
 *
 * Plain server-rendered markup, not a charting library: the tooltip is CSS,
 * and the x-axis thins its labels with container queries. recharts made up
 * ~40% of the bills page's JavaScript and measured the chart on load (a
 * forced reflow), for a dozen bars and a tooltip.
 */
export function MonthBars<T extends MonthBar>({
  bars,
  locale,
  currency,
  renderBar,
  tooltipOnTap,
}: MonthBarsProps<T>) {
  const intlLocale = toIntlLocale(locale);
  const maxAmount = Math.max(0, ...bars.map((bar) => bar.amount));

  return (
    <div className="@container">
      <ol className="flex h-[180px] pt-2">
        {bars.map((bar, index) => {
          // A credit balance can make a bill negative; it draws as empty,
          // never as a bar below the axis.
          const heightPct =
            maxAmount > 0 ? (Math.max(bar.amount, 0) / maxAmount) * 100 : 0;
          const amount = fmtCurrency(bar.amount, currency);
          const date = monthDate(bar.month);
          const label = date
            .toLocaleString(intlLocale, { month: "short" })
            .toUpperCase();
          return (
            <li key={bar.month} className="flex min-w-0 flex-1">
              {renderBar(bar, {
                "aria-label": `${date.toLocaleString(intlLocale, { month: "long", year: "numeric" })}: ${amount}`,
                className:
                  // `min-w-0`, or the bars with a label under them get wider
                  // than the others when there's little room.
                  "group flex min-w-0 flex-1 flex-col rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-highlight/50",
                children: (
                  <>
                    <span className="relative flex flex-1 items-end px-[10%]">
                      <span
                        className="w-full rounded-t-[4px] transition-colors"
                        style={{
                          height: `${heightPct}%`,
                          backgroundColor: bar.fill,
                        }}
                      />
                      <span
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute z-10 whitespace-nowrap rounded-lg border border-border bg-card px-3 py-2 shadow-md opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100",
                          tooltipOnTap && "group-focus:opacity-100",
                          tooltipAnchorClass(index, bars.length),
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
                          xAxisLabelClass(index, bars.length),
                        )}
                      >
                        {label}
                      </span>
                    </span>
                  </>
                ),
              })}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

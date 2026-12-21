"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { useAuth } from "@/components/auth/auth-provider";
import { fmtCurrency, toIntlLocale } from "@/lib/format";
import type { CreditCardBill } from "@/lib/types";

interface BillsChartProps {
  cardId: string;
  bills: CreditCardBill[];
  selectedMonth: string;
  locale: string;
}

function monthLabel(month: string, locale: string): string {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  return new Date(year, mon - 1, 1)
    .toLocaleString(toIntlLocale(locale), { month: "short" })
    .toUpperCase();
}

/** bar color: full highlight for the selected month, dimmed highlight for other unpaid bills (current/overdue/future), dimmed gray for paid (past) ones. Exported for a direct unit test — rendering the actual recharts bars in jsdom isn't worth the setup for a pure color-mapping function. */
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

/**
 * where a bar click navigates. Carries `?card=` along with `?month=` — the
 * page falls back to the user's *first* card without it, so a month-only URL
 * silently switched a second card's chart back to the first card. Exported
 * for a direct unit test, same reason as `barFill`.
 */
export function billMonthHref(
  pathname: string,
  cardId: string,
  month: string,
): string {
  return `${pathname}?${new URLSearchParams({ card: cardId, month })}`;
}

interface TooltipPayload {
  payload?: CreditCardBill;
}

function CustomTooltip({
  active,
  payload,
  locale,
  currency,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  locale: string;
  currency: string;
}) {
  if (!active || !payload?.length) return null;
  const bill = payload[0]?.payload;
  if (!bill) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-md">
      <p className="font-sans text-xs text-muted-foreground uppercase mb-0.5">
        {monthLabel(bill.month, locale)}
      </p>
      <p className="font-sans text-sm font-semibold text-foreground">
        {fmtCurrency(bill.amount, currency)}
      </p>
    </div>
  );
}

/**
 * recharts bar chart of all 13 months of bills
 *
 * clicking a bar updates the `?month=` search param (keeping `?card=`) (`router.push`), which is how the parent page decides `selectedMonth` — this chart is the only month-picker on the bills summary page
 */
export function BillsChart({
  cardId,
  bills,
  selectedMonth,
  locale,
}: BillsChartProps) {
  const router = useRouter();
  const pathname = usePathname();
  // Read directly from the auth context, same as the client dialogs
  // elsewhere in this directory (`AnteciparDialog`) — `locale` above
  // happens to be threaded as a prop instead, an earlier choice this
  // doesn't need to unwind.
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";

  return (
    <div className="bg-card border border-border rounded-xl p-5 [&_.recharts-surface]:outline-none [&_path]:outline-none">
      <ResponsiveContainer width="100%" height={180}>
        <BarChart
          data={bills}
          margin={{ top: 8, right: 0, left: 0, bottom: 0 }}
        >
          <XAxis
            dataKey="month"
            tickFormatter={(v: string) => monthLabel(v, locale)}
            tick={{
              fontSize: 11,
              fontFamily: "var(--font-sans)",
              fill: "var(--muted-foreground)",
            }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            content={<CustomTooltip locale={locale} currency={currency} />}
            cursor={false}
          />
          <Bar
            dataKey="amount"
            radius={[4, 4, 0, 0]}
            cursor="pointer"
            activeBar={false}
            // biome-ignore lint/suspicious/noExplicitAny: recharts merges bar geometry into click data
            onClick={(data: any) => {
              router.push(billMonthHref(pathname, cardId, data.month), {
                scroll: false,
              });
            }}
          >
            {bills.map((bill) => (
              <Cell
                key={bill.month}
                style={{ fill: barFill(bill, selectedMonth) }}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

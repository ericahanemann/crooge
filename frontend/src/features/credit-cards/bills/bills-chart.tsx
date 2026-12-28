import { MonthBars } from "@/components/month-bars";
import { Link } from "@/i18n/navigation";
import type { CreditCardBill } from "@/lib/types";

interface BillsChartProps {
  cardId: string;
  bills: CreditCardBill[];
  selectedMonth: string;
  locale: string;
  currency: string;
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

/**
 * Bar chart of the card's bills, oldest first. Clicking a bar sets `?month=`
 * (and keeps `?card=`: without it the page falls back to the user's first
 * card), which is how the page picks `selectedMonth`. It's the only month
 * picker on the bills summary page. Being links also makes the bars
 * keyboard-reachable.
 */
export function BillsChart({
  cardId,
  bills,
  selectedMonth,
  locale,
  currency,
}: BillsChartProps) {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <MonthBars
        bars={bills.map((bill) => ({
          month: bill.month,
          amount: bill.amount,
          fill: barFill(bill, selectedMonth),
        }))}
        locale={locale}
        currency={currency}
        renderBar={({ month }, props) => (
          <Link
            href={{
              pathname: "/credit-cards/bills-summary",
              query: { card: cardId, month },
            }}
            scroll={false}
            // A dynamic page per bar: prefetching all of them on load
            // would cost one server render each for a click on one.
            prefetch={false}
            aria-current={month === selectedMonth ? "true" : undefined}
            {...props}
          />
        )}
      />
    </div>
  );
}

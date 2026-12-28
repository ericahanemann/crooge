import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { LABEL_SLOT_PX, xAxisLabelMinWidth } from "@/components/month-bars";
import type { CreditCardBill } from "@/lib/types";
import { render, screen } from "../../../../tests/setup/test-utils";
import { BillsChart, barFill } from "./bills-chart";

// next-intl's real `Link` needs Next's router runtime, which this environment
// doesn't load (same reason the other tests mock `@/i18n/navigation`). This
// stand-in renders the canonical pathname + query it was handed.
vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    scroll: _scroll,
    prefetch: _prefetch,
    ...props
  }: Omit<ComponentProps<"a">, "href"> & {
    href: { pathname: string; query: Record<string, string> };
    scroll?: boolean;
    prefetch?: boolean;
  }) => (
    <a
      href={`${href.pathname}?${new URLSearchParams(href.query)}`}
      {...props}
    />
  ),
}));

function bill(
  status: CreditCardBill["status"],
  month = "2026-09",
  amount = 100,
): CreditCardBill {
  return { month, amount, status, closingDate: "", dueDate: "" };
}

describe("BillsChart", () => {
  const bills = [
    bill("paid", "2026-10", 250),
    bill("current", "2026-11", 500),
    bill("future", "2026-12", 120),
  ];

  it("links every bar to its month, keeping the selected card so a click doesn't fall back to the first card", () => {
    render(
      <BillsChart
        cardId="card-2"
        bills={bills}
        selectedMonth="2026-11"
        locale="en"
        currency="USD"
      />,
    );

    const december = screen.getByRole("link", {
      name: "December 2026: $120.00",
    });
    expect(december).toHaveAttribute(
      "href",
      "/credit-cards/bills-summary?card=card-2&month=2026-12",
    );
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("marks the selected month's bar as current", () => {
    render(
      <BillsChart
        cardId="card-1"
        bills={bills}
        selectedMonth="2026-11"
        locale="en"
        currency="USD"
      />,
    );

    expect(
      screen.getByRole("link", { name: "November 2026: $500.00" }),
    ).toHaveAttribute("aria-current", "true");
    expect(
      screen.getByRole("link", { name: "October 2026: $250.00" }),
    ).not.toHaveAttribute("aria-current");
  });
});

describe("barFill", () => {
  it("highlights the selected month regardless of status", () => {
    expect(barFill(bill("paid"), "2026-09")).toBe("var(--highlight)");
  });

  it("dims the highlight (not gray) for an overdue bill, same as current/future — it's still unpaid", () => {
    const current = barFill(bill("current"), "2026-11");
    const overdue = barFill(bill("overdue"), "2026-11");
    const future = barFill(bill("future"), "2026-11");
    expect(overdue).toBe(current);
    expect(overdue).toBe(future);
  });

  it("grays out a paid bill that isn't the selected month", () => {
    const paid = barFill(bill("paid"), "2026-11");
    const current = barFill(bill("current"), "2026-11");
    expect(paid).not.toBe(current);
  });
});

describe("xAxisLabelMinWidth", () => {
  it("always labels the latest bill", () => {
    expect(xAxisLabelMinWidth(59, 60)).toBe(0);
    expect(xAxisLabelMinWidth(0, 1)).toBe(0);
  });

  it("never crowds labels closer than one slot, whatever the bill count and chart width", () => {
    for (let count = 1; count <= 60; count++) {
      for (let width = 200; width <= 1400; width += 8) {
        const visible = Array.from({ length: count }, (_, i) => i).filter(
          (i) => xAxisLabelMinWidth(i, count) <= width,
        );
        const band = width / count;
        for (let k = 1; k < visible.length; k++) {
          const gap = ((visible[k] ?? 0) - (visible[k - 1] ?? 0)) * band;
          expect(gap).toBeGreaterThanOrEqual(LABEL_SLOT_PX);
        }
      }
    }
  });

  it("labels every bar once the chart is wide enough", () => {
    const count = 13;
    const width = count * LABEL_SLOT_PX;
    for (let i = 0; i < count; i++) {
      expect(xAxisLabelMinWidth(i, count)).toBeLessThanOrEqual(width);
    }
  });
});

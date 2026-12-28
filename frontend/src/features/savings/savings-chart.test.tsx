import { describe, expect, it } from "vitest";
import { render, screen } from "../../../tests/setup/test-utils";
import { SavingsChart } from "./savings-chart";

const months = (...totals: number[]) =>
  totals.map((total, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    total,
  }));

describe("SavingsChart", () => {
  it("says what there was in each month, to anyone and by keyboard", () => {
    render(<SavingsChart months={months(0, 1000, 1500)} currency="BRL" />);

    expect(
      screen.getByRole("heading", { name: "LAST 12 MONTHS" }),
    ).toBeInTheDocument();
    const bars = screen.getAllByRole("img");
    expect(bars.map((bar) => bar.getAttribute("aria-label"))).toEqual([
      "January 2026: R$0,00",
      "February 2026: R$1.000,00",
      "March 2026: R$1.500,00",
    ]);
    for (const bar of bars) expect(bar).toHaveAttribute("tabindex", "0");
  });

  it.each([
    ["nothing", months(0, 0, 0)],
    ["a single month", months(0, 0, 500)],
  ])("isn't there with %s to show", (_case, data) => {
    render(<SavingsChart months={data} currency="BRL" />);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });
});

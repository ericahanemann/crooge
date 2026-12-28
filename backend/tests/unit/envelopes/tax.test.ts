import { describe, expect, it } from "vitest";
import { addDays } from "../../../src/modules/envelopes/calendar.ts";
import { taxRate } from "../../../src/modules/envelopes/tax.ts";

const START = "2026-01-05";
const onDay = (days: number, investment: "CDB" | "LCI_LCA" | null = "CDB") =>
  taxRate(investment, START, addDays(START, days));

describe("taxRate", () => {
  it.each([
    [30, 0.225],
    [180, 0.225],
    [181, 0.2],
    [360, 0.2],
    [361, 0.175],
    [720, 0.175],
    [721, 0.15],
  ])("after %i days is only income tax, %d", (days, rate) => {
    expect(onDay(days)).toBeCloseTo(rate, 10);
  });

  it.each([
    [1, 0.96],
    [15, 0.5],
    [29, 0.03],
  ])(
    "on day %i the IOF takes %d first, and income tax the rest",
    (days, iof) => {
      expect(onDay(days)).toBeCloseTo(iof + (1 - iof) * 0.225, 10);
    },
  );

  it("goes by when an LCI or LCA was bought, not by when it's sold", () => {
    expect(taxRate("LCI_LCA", "2026-12-31", "2028-01-01")).toBe(0);
    expect(taxRate("LCI_LCA", "2027-01-01", "2027-01-05")).toBe(0.05);
  });

  it("is nothing for money that isn't invested", () => {
    expect(onDay(5, null)).toBe(0);
  });
});

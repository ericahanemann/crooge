import { describe, expect, it } from "vitest";
import type { MonthlySummary } from "@/lib/types";
import { remainingBudget } from "./budget";

const month = (overrides: Partial<MonthlySummary>): MonthlySummary => ({
  balance: 0,
  income: 5000,
  spent: 2000,
  saved: 0,
  withdrawn: 0,
  ...overrides,
});

describe("remainingBudget", () => {
  it("sets the savings goal aside from the income", () => {
    expect(remainingBudget(month({}), 0)).toBe(3000);
    expect(remainingBudget(month({}), 20)).toBe(2000);
  });

  it("isn't lowered by money put into envelopes, which the goal already covers", () => {
    expect(remainingBudget(month({ saved: 1000 }), 20)).toBe(2000);
  });

  it("grows by money taken out, so that spending it costs nothing", () => {
    expect(remainingBudget(month({ spent: 5000, withdrawn: 3000 }), 20)).toBe(
      2000,
    );
  });

  it("only counts what was taken out beyond what was put in", () => {
    expect(remainingBudget(month({ saved: 100, withdrawn: 100 }), 0)).toBe(
      3000,
    );
    expect(remainingBudget(month({ saved: 100, withdrawn: 250 }), 0)).toBe(
      3150,
    );
  });
});

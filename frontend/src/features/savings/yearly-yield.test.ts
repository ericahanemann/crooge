import { describe, expect, it } from "vitest";
import { yearlyYield } from "./yearly-yield";

describe("yearlyYield", () => {
  it("is the CDI itself at 100%", () => {
    expect(yearlyYield(100, 13.65)).toBeCloseTo(13.65, 6);
  });

  it("applies the percentage to each day, like the envelope's yield does", () => {
    expect(yearlyYield(110, 13.65)).toBeCloseTo(15.11, 2);
    expect(yearlyYield(90, 13.65)).toBeCloseTo(12.21, 2);
  });
});

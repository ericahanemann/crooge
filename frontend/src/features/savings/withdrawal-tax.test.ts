import { describe, expect, it } from "vitest";
import { withdrawalTax } from "./withdrawal-tax";

const deposits = [
  { net: 100, tax: 3 },
  { net: 50, tax: 5 },
];

describe("withdrawalTax", () => {
  it("uses up the first deposit before touching the next", () => {
    expect(withdrawalTax(50, deposits)).toBe(1.5);
    expect(withdrawalTax(100, deposits)).toBe(3);
    expect(withdrawalTax(110, deposits)).toBe(4);
  });

  it("stops at everything there is", () => {
    expect(withdrawalTax(1000, deposits)).toBe(8);
    expect(withdrawalTax(10, [])).toBe(0);
  });
});

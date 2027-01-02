import { describe, expect, it } from "vitest";
import { typicalOf } from "../../../src/modules/transactions/typical-spending.ts";

describe("typicalOf", () => {
  it.each([
    ["the middle one of an odd number of months", [300, 100, 200], 200],
    [
      "halfway between the middle two of an even number",
      [400, 100, 300, 200],
      250,
    ],
    ["whole cents", [100, 101, 102, 500], 102],
    ["the same whatever one expensive month cost", [100, 200, 999_999], 200],
  ])("is %s", (_case, months, expected) => {
    expect(typicalOf(months)).toBe(expected);
  });

  it("needs three months with something in them", () => {
    expect(typicalOf([])).toBeUndefined();
    expect(typicalOf([100, 200])).toBeUndefined();
    expect(typicalOf([100, 0, 200, 0])).toBeUndefined();
  });

  it("leaves out months when the app wasn't used, instead of counting them as nothing spent", () => {
    expect(typicalOf([0, 0, 0, 100, 200, 300])).toBe(200);
  });
});

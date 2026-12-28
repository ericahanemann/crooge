import { describe, expect, it } from "vitest";
import {
  scaleShare,
  splitShare,
  toCents,
} from "../../../src/modules/shared-expenses/split.ts";
import { generateInstallments } from "../../../src/modules/transactions/generate-occurrences.ts";

function installmentCents(total: number, count: number) {
  return generateInstallments(
    total,
    count,
    new Date("2026-01-10"),
  ).occurrences.map((occurrence) => toCents(occurrence.amount));
}

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe("splitShare", () => {
  it("splits evenly when everything divides", () => {
    expect(splitShare(15_000, [10_000, 10_000, 10_000])).toEqual([
      5_000, 5_000, 5_000,
    ]);
  });

  it("makes a 100% share equal to the installments themselves", () => {
    const installments = installmentCents(1318.2, 24);
    expect(splitShare(131_820, installments)).toEqual(installments);
  });

  // The last installment of 1318.20 in 24 is 12 cents short of the others,
  // so rounding each share on its own overshoots it by far more than a cent.
  it.each([
    { total: 1318.2, count: 24, friends: 2 },
    { total: 100, count: 3, friends: 2 },
    { total: 999.99, count: 120, friends: 10 },
    { total: 0.5, count: 12, friends: 3 },
  ])(
    "keeps $friends full-split shares of $total in $count within a cent per friend of every installment",
    ({ total, count, friends }) => {
      const installments = installmentCents(total, count);
      const share = Math.floor(toCents(total) / friends);
      const split = splitShare(share, installments);

      expect(sum(split)).toBe(share);
      split.forEach((cents, i) => {
        expect(cents).toBeGreaterThanOrEqual(0);
        expect(cents * friends).toBeLessThan(
          (installments[i] as number) + friends,
        );
      });
    },
  );

  it("stays exact at the largest amount the column holds", () => {
    const max = 999_999_999_999;
    expect(sum(splitShare(max, [333_333_333_333, 666_666_666_666]))).toBe(max);
  });
});

describe("scaleShare", () => {
  it("copies the amount between equal installments", () => {
    expect(scaleShare(1_667, 3_333, 3_333)).toBe(1_667);
  });

  it("shrinks a full share to fit a smaller installment", () => {
    expect(scaleShare(5_493, 5_493, 5_481)).toBe(5_481);
  });
});

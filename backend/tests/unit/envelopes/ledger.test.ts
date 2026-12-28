import { describe, expect, it } from "vitest";
import {
  dailyExtremes,
  envelopeTotals,
} from "../../../src/modules/envelopes/ledger.ts";

describe("envelopeTotals", () => {
  it("adds up each kind without floating-point residue", () => {
    expect(
      envelopeTotals([
        { kind: "STARTING", amount: "0.10" },
        { kind: "DEPOSIT", amount: "0.20" },
        { kind: "WITHDRAWAL", amount: "-0.05" },
        { kind: "ADJUSTMENT", amount: "0.01" },
      ]),
    ).toEqual({ total: 0.26, deposited: 0.3, withdrawn: 0.05, yielded: 0.01 });
  });

  it("is all zeros, never -0, without entries", () => {
    expect(envelopeTotals([])).toEqual({
      total: 0,
      deposited: 0,
      withdrawn: 0,
      yielded: 0,
    });
  });
});

describe("dailyExtremes", () => {
  it("finds a dip below zero even when the end is fine", () => {
    expect(dailyExtremes([100, -150, 200])).toEqual({
      lowest: -50,
      highest: 150,
    });
  });

  it("starts from an empty envelope", () => {
    expect(dailyExtremes([])).toEqual({ lowest: 0, highest: 0 });
    expect(dailyExtremes([100])).toEqual({ lowest: 0, highest: 100 });
  });
});

import { describe, expect, it } from "vitest";
import { equalShare } from "./share-math";

describe("equalShare", () => {
  it.each([
    // total, already fixed, friends, each friend's share
    [20_000, 0, 1, 10_000],
    [10_000, 0, 2, 3_333],
    [15_000, 5_000, 1, 5_000],
    [100, 200, 1, 0],
    [1, 0, 3, 0],
  ])(
    "splits %i cents, less %i, with %i friends into %i each",
    (total, fixed, friends, share) => {
      expect(equalShare(total, fixed, friends)).toBe(share);
    },
  );
});

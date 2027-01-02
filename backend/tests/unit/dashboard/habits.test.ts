import { describe, expect, it } from "vitest";
import {
  categoriesOffUsual,
  monthsSoFar,
  smallPurchaseLimit,
  smallPurchases,
} from "../../../src/modules/dashboard/habits.ts";
import type { OwnExpense } from "../../../src/modules/transactions/own-expenses.ts";

const expense = (
  date: string,
  cents: number,
  category = "food",
  timing: OwnExpense["timing"] = "ONE_TIME",
): OwnExpense => ({ date, cents, category, timing });

/** The same expense in September, October and November 2026. */
const everyMonth = (day: string, cents: number, category?: string) =>
  ["2026-09", "2026-10", "2026-11"].map((month) =>
    expense(`${month}-${day}`, cents, category),
  );

describe("monthsSoFar", () => {
  const cents = (months: OwnExpense[][] | undefined) =>
    months?.map((month) => month.map((found) => found.cents));

  it("only goes up to today's day of the month, in every month", () => {
    const expenses = [
      ...everyMonth("14", 100),
      ...everyMonth("15", 7),
      expense("2026-12-14", 50),
      expense("2026-12-15", 3),
    ];
    const found = monthsSoFar(expenses, "2026-12-14");
    expect(found?.current.map((row) => row.cents)).toEqual([50]);
    expect(cents(found?.past)).toEqual([[100], [100], [100]]);
  });

  it("keeps a month with nothing by this day, since spending nothing yet is a habit too", () => {
    const expenses = [...everyMonth("28", 100)];
    expect(monthsSoFar(expenses, "2026-12-14")).toEqual({
      current: [],
      past: [[], [], []],
    });
  });

  it("counts the whole month on its last day, however short it is", () => {
    const expenses = [
      expense("2026-10-31", 1),
      expense("2026-12-31", 2),
      expense("2027-01-31", 3),
      expense("2027-02-28", 4),
    ];
    expect(cents(monthsSoFar(expenses, "2027-02-28")?.past)).toEqual([
      [1],
      [2],
      [3],
    ]);
    expect(cents(monthsSoFar(expenses, "2027-02-27")?.past)).toEqual([
      [],
      [],
      [],
    ]);
  });

  it("has nothing to say in the first week of the month", () => {
    expect(monthsSoFar(everyMonth("01", 100), "2026-12-07")).toBeUndefined();
    expect(monthsSoFar(everyMonth("01", 100), "2026-12-08")).toBeDefined();
  });

  it("needs three past months, and this one isn't one of them", () => {
    const expenses = [
      expense("2026-10-01", 100),
      expense("2026-11-01", 100),
      expense("2026-12-01", 100),
    ];
    expect(monthsSoFar(expenses, "2026-12-14")).toBeUndefined();
  });
});

describe("categoriesOffUsual", () => {
  const TYPICAL_MONTH = 100_000;
  const months = (past: OwnExpense[][], current: OwnExpense[]) => ({
    past,
    current,
  });
  const spent = (cents: number, category?: string) => [
    expense("2026-12-01", cents, category),
  ];

  it("finds both directions, the furthest from the usual first", () => {
    const past = [
      ...spent(30_000, "food"),
      ...spent(20_000, "transport"),
      ...spent(10_000, "health"),
    ];
    const found = categoriesOffUsual(
      months(
        [past, past, past],
        [
          ...spent(35_000, "food"),
          ...spent(12_000, "transport"),
          ...spent(10_000, "health"),
        ],
      ),
      TYPICAL_MONTH,
    );
    // 5.000 on food is less than a fifth of what it usually is.
    expect(found).toEqual([
      { category: "transport", cents: 12_000, usualCents: 20_000 },
    ]);
  });

  it("counts a month without the category as zero", () => {
    const found = categoriesOffUsual(
      months([spent(9_000, "gifts"), [], []], spent(8_000, "gifts")),
      TYPICAL_MONTH,
    );
    expect(found).toEqual([{ category: "gifts", cents: 8_000, usualCents: 0 }]);
  });

  it("shows one the user usually has and hasn't spent on yet", () => {
    const found = categoriesOffUsual(
      months([spent(9_000), spent(9_000), spent(9_000)], []),
      TYPICAL_MONTH,
    );
    expect(found).toEqual([{ category: "food", cents: 0, usualCents: 9_000 }]);
  });

  it("ignores what's too little to matter in a month, even when it doubled", () => {
    const past = spent(1_000);
    expect(
      categoriesOffUsual(
        months([past, past, past], spent(2_999)),
        TYPICAL_MONTH,
      ),
    ).toEqual([]);
    expect(
      categoriesOffUsual(
        months([past, past, past], spent(3_000)),
        TYPICAL_MONTH,
      ),
    ).toHaveLength(1);
  });

  it("stops at three", () => {
    const current = ["a", "b", "c", "d"].flatMap((category, i) =>
      spent(10_000 * (i + 1), category),
    );
    const found = categoriesOffUsual(
      months([[], [], []], current),
      TYPICAL_MONTH,
    );
    expect(found.map(({ category }) => category)).toEqual(["d", "c", "b"]);
  });
});

describe("smallPurchaseLimit", () => {
  it.each([
    [[3_750], 4_000],
    [[1_000, 3_400, 90_000], 3_000],
    [[12_500], 10_000],
    [[950], 1_000],
  ])("turns %j into the round number %i", (amounts, expected) => {
    const history = amounts.map((cents) => expense("2026-10-01", cents));
    expect(smallPurchaseLimit(history)).toBe(expected);
  });

  it("only looks at what was bought one at a time", () => {
    const history = [
      expense("2026-10-01", 5_000),
      expense("2026-10-01", 100, "food", "RECURRING"),
      expense("2026-10-01", 100, "food", "INSTALLMENT"),
    ];
    expect(smallPurchaseLimit(history)).toBe(5_000);
    expect(smallPurchaseLimit(history.slice(1))).toBeUndefined();
  });
});

describe("smallPurchases", () => {
  const usual = [expense("2026-10-01", 1_000), expense("2026-10-01", 2_000)];
  const past = [usual, usual, usual];

  it("adds up what cost less than the limit when it's more than usual", () => {
    const current = [
      expense("2026-12-01", 3_999),
      expense("2026-12-02", 100),
      expense("2026-12-02", 4_000),
      expense("2026-12-02", 100, "food", "RECURRING"),
    ];
    expect(smallPurchases({ current, past }, 4_000)).toEqual({
      count: 2,
      cents: 4_099,
      limit: 4_000,
      usualCents: 3_000,
    });
  });

  it("isn't news when it's the usual, or when there's no usual", () => {
    const current = [expense("2026-12-01", 3_000)];
    expect(smallPurchases({ current, past }, 4_000)).toBeUndefined();
    expect(
      smallPurchases({ current, past: [[], [], []] }, 4_000),
    ).toBeUndefined();
  });
});

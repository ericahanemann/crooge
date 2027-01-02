import { describe, expect, it } from "vitest";
import {
  type CommitmentsInput,
  planCommitments,
} from "../../../src/modules/dashboard/commitments.ts";

const schedule = (closingDay: number, dueDay: number) => [
  { effectiveFrom: "0000-01", closingDay, dueDay },
];

/** Closes on the 20th, and is due on the 10th of the next month. */
const CARD = { id: "card", schedules: schedule(20, 10) };

const purchase = (
  date: string,
  cents: number,
  rest: Partial<CommitmentsInput["purchases"][number]> = {},
) => ({
  description: "Purchase",
  cents,
  date: new Date(date),
  groupId: null,
  creditCardId: null,
  ...rest,
});

const installments = (
  description: string,
  cents: number,
  dates: string[],
  creditCardId: string | null = null,
) =>
  dates.map((date) =>
    purchase(date, cents, { description, groupId: description, creditCardId }),
  );

const series = (
  startDate: string,
  cents: number,
  rest: Partial<CommitmentsInput["series"][number]> = {},
) => ({
  cents,
  frequency: "MONTHLY" as const,
  creditCardId: null,
  startDate: new Date(startDate),
  endDate: null,
  ...rest,
});

function plan(input: Partial<CommitmentsInput>) {
  return planCommitments({
    currentMonth: "2026-11",
    cards: [CARD],
    series: [],
    purchases: [],
    settledBills: [],
    ...input,
  });
}

/** Only the months with something in them. */
function monthly(
  input: Partial<CommitmentsInput>,
  kind: "recurring" | "cardBills" | "installments",
) {
  return Object.fromEntries(
    plan(input)
      .months.filter((month) => month[kind] > 0)
      .map((month) => [month.month, month[kind]]),
  );
}

describe("planCommitments", () => {
  it("covers the current month and the five after it, across a new year", () => {
    const { months, release } = plan({});
    expect(months.map(({ month }) => month)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
    ]);
    expect(release).toBeUndefined();
  });

  describe("recurring expenses", () => {
    it("repeats a monthly one in every month", () => {
      const found = monthly(
        { series: [series("2026-01-15", 100)] },
        "recurring",
      );
      expect(Object.values(found)).toEqual([100, 100, 100, 100, 100, 100]);
    });

    it("has an annual one only in its month", () => {
      const found = monthly(
        { series: [series("2024-02-10", 900, { frequency: "ANNUAL" })] },
        "recurring",
      );
      expect(found).toEqual({ "2027-02": 900 });
    });

    it("starts and stops when the series does", () => {
      const found = monthly(
        {
          series: [
            series("2027-03-05", 100),
            // Cancelled from January's on.
            series("2026-01-05", 7, { endDate: new Date("2027-01-05") }),
          ],
        },
        "recurring",
      );
      expect(found).toEqual({
        "2026-11": 7,
        "2026-12": 7,
        "2027-03": 100,
        "2027-04": 100,
      });
    });

    it("puts one that's charged to a card in the bill, in the month it's due", () => {
      const input = {
        series: [
          series("2026-10-19", 100, { creditCardId: "card" }),
          // On the closing day, so it's already in the next bill.
          series("2026-10-20", 7, { creditCardId: "card" }),
        ],
      };
      expect(monthly(input, "recurring")).toEqual({});
      expect(monthly(input, "cardBills")).toEqual({
        "2026-11": 100,
        "2026-12": 107,
        "2027-01": 107,
        "2027-02": 107,
        "2027-03": 107,
        "2027-04": 107,
      });
    });
  });

  describe("card bills", () => {
    it("counts a purchase in the month its bill is due", () => {
      const found = monthly(
        {
          purchases: [
            purchase("2026-10-05", 100, { creditCardId: "card" }),
            purchase("2026-10-25", 20, { creditCardId: "card" }),
            // Due in October, which is over.
            purchase("2026-09-05", 3, { creditCardId: "card" }),
          ],
        },
        "cardBills",
      );
      expect(found).toEqual({ "2026-11": 100, "2026-12": 20 });
    });

    it("follows each card's own dates", () => {
      const found = monthly(
        {
          // Due in the same month it closes.
          cards: [CARD, { id: "other", schedules: schedule(5, 12) }],
          purchases: [
            purchase("2026-11-02", 100, { creditCardId: "card" }),
            purchase("2026-11-02", 20, { creditCardId: "other" }),
          ],
        },
        "cardBills",
      );
      expect(found).toEqual({ "2026-11": 20, "2026-12": 100 });
    });

    it("counts a bill that was paid early in the month it was paid, for what was paid", () => {
      const found = monthly(
        {
          purchases: [purchase("2026-11-25", 100, { creditCardId: "card" })],
          settledBills: [
            {
              creditCardId: "card",
              cycleMonth: "2026-12",
              cents: 90,
              date: new Date("2026-11-28"),
            },
          ],
        },
        "cardBills",
      );
      expect(found).toEqual({ "2026-11": 90 });
    });

    it("leaves out a bill that was paid before this month", () => {
      const found = monthly(
        {
          purchases: [purchase("2026-10-05", 100, { creditCardId: "card" })],
          settledBills: [
            {
              creditCardId: "card",
              cycleMonth: "2026-10",
              cents: 100,
              date: new Date("2026-10-28"),
            },
          ],
        },
        "cardBills",
      );
      expect(found).toEqual({});
    });
  });

  it("counts installments without a card in their own month", () => {
    const found = monthly(
      { purchases: installments("Sofa", 50, ["2026-11-10", "2026-12-10"]) },
      "installments",
    );
    expect(found).toEqual({ "2026-11": 50, "2026-12": 50 });
  });

  describe("release", () => {
    it("is the month after the first purchase to be paid off", () => {
      const { release } = plan({
        purchases: [
          ...installments("Sofa", 50, [
            "2026-11-10",
            "2026-12-10",
            "2027-01-10",
          ]),
          ...installments("Trip", 80, [
            "2026-11-10",
            "2026-12-10",
            "2027-01-10",
            "2027-02-10",
          ]),
        ],
      });
      expect(release).toEqual({
        month: "2027-02",
        cents: 50,
        descriptions: ["Sofa"],
      });
    });

    it("adds up what ends in the same month, the most expensive first", () => {
      const { release } = plan({
        purchases: [
          ...installments("Sofa", 50, ["2026-11-10", "2026-12-10"]),
          ...installments("Trip", 80, ["2026-11-02", "2026-12-02"]),
        ],
      });
      expect(release).toEqual({
        month: "2027-01",
        cents: 130,
        descriptions: ["Trip", "Sofa"],
      });
    });

    it("goes by when the last bill is due for what's on a card", () => {
      const { release } = plan({
        purchases: installments(
          "Phone",
          50,
          ["2026-10-25", "2026-11-25"],
          "card",
        ),
      });
      // Bought on Nov 25, closes on Dec 20, due on Jan 10.
      expect(release?.month).toBe("2027-02");
    });

    it("says nothing about a purchase that goes on after the months shown", () => {
      const { release } = plan({
        purchases: installments("Car", 50, [
          "2026-11-10",
          "2026-12-10",
          "2027-01-10",
          "2027-02-10",
          "2027-03-10",
          "2027-04-10",
          "2027-05-10",
        ]),
      });
      expect(release).toBeUndefined();
    });

    it("doesn't count what isn't bought in installments", () => {
      const { release } = plan({
        purchases: [purchase("2026-11-02", 100, { creditCardId: "card" })],
      });
      expect(release).toBeUndefined();
    });
  });
});

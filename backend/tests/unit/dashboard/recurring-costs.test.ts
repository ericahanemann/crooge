import { describe, expect, it } from "vitest";
import {
  type ActiveSeries,
  coveredBy,
  yearlyCosts,
} from "../../../src/modules/dashboard/recurring-costs.ts";

const series = (
  description: string,
  cents: number,
  rest: Partial<ActiveSeries> = {},
): ActiveSeries => ({
  id: description,
  description,
  cents,
  frequency: "MONTHLY",
  startDate: new Date("2026-01-10"),
  ...rest,
});

const annual = (startDate: string) =>
  series("Domain", 12_000, {
    frequency: "ANNUAL",
    startDate: new Date(startDate),
  });

describe("yearlyCosts", () => {
  it("compares monthly and annual ones by what they cost in a year", () => {
    const found = yearlyCosts(
      [series("Music", 900), annual("2024-02-10"), series("Rent", 200_000)],
      "2026-12-14",
    );
    expect(found).toEqual([
      { id: "Rent", description: "Rent", yearlyCents: 2_400_000 },
      {
        id: "Domain",
        description: "Domain",
        yearlyCents: 12_000,
        nextDate: "2027-02-10",
      },
      { id: "Music", description: "Music", yearlyCents: 10_800 },
    ]);
  });

  it.each([
    ["on the day itself", "2024-12-14", "2026-12-14"],
    ["the day after", "2024-12-13", "2027-12-13"],
    ["before it starts", "2028-03-01", "2028-03-01"],
  ])("finds the next annual charge %s", (_, startDate, expected) => {
    const [found] = yearlyCosts([annual(startDate)], "2026-12-14");
    expect(found?.nextDate).toBe(expected);
  });
});

describe("coveredBy", () => {
  const all = [
    series("Internet", 9_000),
    series("Music", 2_000),
    series("Gym", 5_000),
    series("Cloud", 500),
    annual("2024-02-10"),
  ];

  it("goes from the most expensive down, with what's left", () => {
    expect(coveredBy(11_500, all)).toEqual(["Internet", "Music"]);
    expect(coveredBy(8_000, all)).toEqual(["Gym", "Music"]);
  });

  it("never names more than two", () => {
    expect(coveredBy(1_000_000, all)).toEqual(["Internet", "Gym"]);
  });

  it("is empty when it doesn't pay for any", () => {
    expect(coveredBy(499, all)).toEqual([]);
  });
});

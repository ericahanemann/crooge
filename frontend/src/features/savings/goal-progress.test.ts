import { describe, expect, it } from "vitest";
import { goalProgress } from "./goal-progress";

const today = new Date(2026, 11, 28);

describe("goalProgress", () => {
  it("says how much to save a month until the goal's month", () => {
    expect(
      goalProgress(5031, { amount: 10000, date: "2027-10-15" }, today),
    ).toEqual({ percent: 50, reached: false, missed: false, monthly: 496.9 });
  });

  it("rounds the monthly amount up, so the last month isn't short", () => {
    expect(
      goalProgress(0, { amount: 100, date: "2027-03-01" }, today).monthly,
    ).toBe(33.34);
  });

  it("asks for everything that's missing when the goal is this month, up to its very day", () => {
    expect(
      goalProgress(40, { amount: 100, date: "2026-12-28" }, today),
    ).toMatchObject({ missed: false, monthly: 60 });
  });

  it("notices a date that has passed", () => {
    const progress = goalProgress(
      40,
      { amount: 100, date: "2026-12-27" },
      today,
    );
    expect(progress).toEqual({ percent: 40, reached: false, missed: true });
  });

  it("never shows 100% before it's all there", () => {
    expect(goalProgress(99.99, { amount: 100 }, today)).toEqual({
      percent: 99,
      reached: false,
      missed: false,
    });
  });

  it("stops at 100%, and doesn't care about the date once reached", () => {
    expect(
      goalProgress(150, { amount: 100, date: "2020-01-01" }, today),
    ).toEqual({ percent: 100, reached: true, missed: false });
  });
});

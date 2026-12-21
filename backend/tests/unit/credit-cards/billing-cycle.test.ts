import { describe, expect, it } from "vitest";
import {
  type CardSchedule,
  cardSchedules,
  cycleDateFilter,
  datesForCycleMonth,
  firstCycleForNewSchedule,
  getCycleForDate,
  SCHEDULE_START,
} from "../../../src/modules/credit-cards/billing-cycle.ts";

function utc(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day));
}

/** A card that's never had its schedule changed. */
function fixed(closingDay: number, dueDay: number): CardSchedule[] {
  return cardSchedules({ closingDay, dueDay });
}

/** Closed on the 10th (due the 20th) until the 2026-04 cycle, on the 25th (due the 5th) from then on. */
const changedInApril: CardSchedule[] = [
  { effectiveFrom: SCHEDULE_START, closingDay: 10, dueDay: 20 },
  { effectiveFrom: "2026-04", closingDay: 25, dueDay: 5 },
];

describe("getCycleForDate", () => {
  it("stays in the current month's cycle when the day is before closingDay", () => {
    const result = getCycleForDate(fixed(10, 20), utc(2026, 3, 5));
    expect(result.cycleMonth).toBe("2026-03");
  });

  it("rolls into next month's cycle when the day is on closingDay itself", () => {
    const result = getCycleForDate(fixed(10, 20), utc(2026, 3, 10));
    expect(result.cycleMonth).toBe("2026-04");
  });

  it("rolls into next month's cycle when the day is after closingDay", () => {
    const result = getCycleForDate(fixed(10, 20), utc(2026, 3, 15));
    expect(result.cycleMonth).toBe("2026-04");
  });

  it("rolls the cycle year over in December", () => {
    const result = getCycleForDate(fixed(10, 20), utc(2025, 12, 15));
    expect(result.cycleMonth).toBe("2026-01");
  });

  it("puts the due date in the same month as closing when dueDay is after closingDay", () => {
    const result = getCycleForDate(fixed(10, 20), utc(2025, 12, 15));
    expect(result.cycleMonth).toBe("2026-01");
    expect(result.dueDate).toEqual(utc(2026, 1, 20));
  });

  it("puts the due date in the month after closing when dueDay is on or before closingDay", () => {
    const result = getCycleForDate(fixed(20, 10), utc(2025, 12, 15));
    expect(result.cycleMonth).toBe("2025-12");
    expect(result.dueDate).toEqual(utc(2026, 1, 10));
  });

  it("rolls the due date's own year over when the next-month due date lands in January", () => {
    const result = getCycleForDate(fixed(20, 10), utc(2025, 12, 5));
    expect(result.cycleMonth).toBe("2025-12");
    expect(result.dueDate).toEqual(utc(2026, 1, 10));
  });

  it("uses whichever schedule was in effect for the cycle", () => {
    expect(getCycleForDate(changedInApril, utc(2026, 3, 15))).toEqual({
      cycleMonth: "2026-04",
      closingDate: utc(2026, 4, 25),
      dueDate: utc(2026, 5, 5),
    });
    expect(getCycleForDate(changedInApril, utc(2026, 2, 15))).toEqual({
      cycleMonth: "2026-03",
      closingDate: utc(2026, 3, 10),
      dueDate: utc(2026, 3, 20),
    });
  });
});

describe("datesForCycleMonth", () => {
  it("keeps a cycle from before a schedule change on its original dates", () => {
    expect(datesForCycleMonth(changedInApril, "2026-03")).toEqual({
      closingDate: utc(2026, 3, 10),
      dueDate: utc(2026, 3, 20),
    });
  });

  it("uses the earliest schedule for cycles predating the whole history", () => {
    const schedules: CardSchedule[] = [
      { effectiveFrom: "2026-01", closingDay: 4, dueDay: 11 },
    ];
    expect(datesForCycleMonth(schedules, "2025-06")).toEqual({
      closingDate: utc(2025, 6, 4),
      dueDate: utc(2025, 6, 11),
    });
  });
});

describe("cycleDateFilter", () => {
  it("windows a cycle from the previous closing date up to its own", () => {
    expect(cycleDateFilter(fixed(10, 20), "2026-03")).toEqual({
      gte: utc(2026, 2, 10),
      lt: utc(2026, 3, 10),
    });
  });

  it("stretches the first cycle after a schedule change so nothing falls between bills", () => {
    expect(cycleDateFilter(changedInApril, "2026-03")).toEqual({
      gte: utc(2026, 2, 10),
      lt: utc(2026, 3, 10),
    });
    expect(cycleDateFilter(changedInApril, "2026-04")).toEqual({
      gte: utc(2026, 3, 10),
      lt: utc(2026, 4, 25),
    });
    expect(cycleDateFilter(changedInApril, "2026-05")).toEqual({
      gte: utc(2026, 4, 25),
      lt: utc(2026, 5, 25),
    });
  });
});

describe("firstCycleForNewSchedule", () => {
  it("applies to the open cycle when the new closing day is still ahead", () => {
    // Today's cycle closes Mar 10; the new closing day (the 12th) hasn't passed either.
    expect(firstCycleForNewSchedule(fixed(10, 20), 12, utc(2026, 3, 5))).toBe(
      "2026-03",
    );
  });

  it("waits for the next cycle when the new closing day has already passed this month", () => {
    // Today's cycle closes Mar 10, but closing on the 3rd would have closed it already.
    expect(firstCycleForNewSchedule(fixed(10, 20), 3, utc(2026, 3, 5))).toBe(
      "2026-04",
    );
  });
});

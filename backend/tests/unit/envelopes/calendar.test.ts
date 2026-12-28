import { describe, expect, it } from "vitest";
import {
  businessDays,
  daysBetween,
  isBusinessDay,
  lastMonths,
  todayInBrazil,
} from "../../../src/modules/envelopes/calendar.ts";

describe("isBusinessDay", () => {
  // Checked against every rate the Central Bank has published since 2000.
  it.each([
    ["2026-02-16", "Carnival Monday"],
    ["2026-02-17", "Carnival Tuesday"],
    ["2026-04-03", "Good Friday"],
    ["2026-04-21", "Tiradentes"],
    ["2026-06-04", "Corpus Christi"],
    ["2026-11-20", "Consciência Negra"],
    ["2026-12-25", "Christmas"],
    ["2026-12-26", "a Saturday"],
    ["2026-12-27", "a Sunday"],
  ])("isn't %s, %s", (date) => {
    expect(isBusinessDay(date)).toBe(false);
  });

  it("is Ash Wednesday, and November 20 before it was a national holiday", () => {
    expect(isBusinessDay("2026-02-18")).toBe(true);
    expect(isBusinessDay("2023-11-20")).toBe(true);
  });
});

it("lists business days without the last date", () => {
  expect(businessDays("2026-12-24", "2026-12-29")).toEqual([
    "2026-12-24",
    "2026-12-28",
  ]);
});

it("lists the last months across a new year, up to the current one", () => {
  expect(lastMonths("2026-01-31", 3)).toEqual([
    { month: "2025-11", next: "2025-12-01" },
    { month: "2025-12", next: "2026-01-01" },
    { month: "2026-01", next: "2026-02-01" },
  ]);
});

it("counts calendar days across a leap day", () => {
  expect(daysBetween("2024-02-28", "2024-03-01")).toBe(2);
});

it("takes the date from Brazil, not from the server", () => {
  expect(todayInBrazil(new Date("2026-03-17T02:59:00Z"))).toBe("2026-03-16");
  expect(todayInBrazil(new Date("2026-03-17T03:00:00Z"))).toBe("2026-03-17");
});

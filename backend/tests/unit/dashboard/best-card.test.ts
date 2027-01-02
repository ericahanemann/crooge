import { describe, expect, it } from "vitest";
import { bestCard } from "../../../src/modules/dashboard/best-card.ts";

const card = (name: string, closingDay: number, dueDay: number) => ({
  id: name,
  name,
  schedules: [{ effectiveFrom: "0000-01", closingDay, dueDay }],
});

describe("bestCard", () => {
  const INTER = card("Inter", 20, 28);
  const NUBANK = card("Nubank", 6, 12);

  it("puts the longest time to pay first", () => {
    const found = bestCard([NUBANK, INTER], "2026-12-30");
    expect(found?.cards).toEqual([
      { id: "Inter", name: "Inter", dueDate: "2027-01-28", daysToPay: 29 },
      { id: "Nubank", name: "Nubank", dueDate: "2027-01-12", daysToPay: 13 },
    ]);
  });

  it("says which card is better next, and from when", () => {
    expect(bestCard([NUBANK, INTER], "2026-12-30")?.next).toEqual({
      name: "Nubank",
      from: "2027-01-06",
      daysToPay: 37,
    });
  });

  it("skips a card that closes sooner but would still give less time", () => {
    const long = card("Long", 1, 28);
    const short = card("Short", 3, 5);
    // On Jan 3, Short gives 33 days, against the 56 left on Long.
    expect(bestCard([short, long], "2027-01-01")).toMatchObject({
      cards: [{ name: "Long", daysToPay: 58 }, { name: "Short" }],
      next: { name: "Long", from: "2027-02-01", daysToPay: 55 },
    });
  });

  it("only mentions a single card when its bill is about to close", () => {
    expect(bestCard([NUBANK], "2026-12-31")).toBeUndefined();
    expect(bestCard([NUBANK], "2027-01-01")).toEqual({
      cards: [
        { id: "Nubank", name: "Nubank", dueDate: "2027-01-12", daysToPay: 11 },
      ],
      next: { name: "Nubank", from: "2027-01-06", daysToPay: 37 },
    });
    // It closed today, so waiting gives nothing anymore.
    expect(bestCard([NUBANK], "2027-01-06")).toBeUndefined();
  });

  it("has nothing to say without cards", () => {
    expect(bestCard([], "2027-01-01")).toBeUndefined();
  });
});

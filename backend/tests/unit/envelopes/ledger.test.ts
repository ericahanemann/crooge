import { describe, expect, it } from "vitest";
import {
  addDays,
  businessDays,
} from "../../../src/modules/envelopes/calendar.ts";
import {
  type LedgerEntry,
  type LedgerInput,
  replay,
} from "../../../src/modules/envelopes/ledger.ts";

// Mondays. Amounts are in cents.
const MONDAY = "2026-03-02";
const NEXT_MONDAY = "2026-03-09";

let sequence = 0;

function entry(
  kind: LedgerEntry["kind"],
  amount: number,
  date: string,
  everything = false,
): LedgerEntry {
  sequence++;
  return {
    id: `${kind.toLowerCase()}-${sequence}`,
    kind,
    amount,
    date,
    createdAt: new Date(sequence * 1000),
    everything,
  };
}

/** 100% of a CDI of 0.05% a day, unless told otherwise. */
function run(
  entries: LedgerEntry[],
  today: string,
  overrides: Partial<LedgerInput> & { rate?: number } = {},
) {
  const { rate = 0.05, ...input } = overrides;
  const [first = today] = entries.map((e) => e.date).sort();
  return replay(
    {
      entries,
      rates: [{ from: "1970-01-01", cdiPercent: 100 }],
      investment: "CDB",
      ...input,
    },
    businessDays(first, today).map((date) => ({ date, rate })),
    today,
  );
}

const lines = (ledger: ReturnType<typeof run>) =>
  ledger.history.map(({ kind, amount, date }) => [kind, amount, date]);

describe("yield", () => {
  it("compounds once per business day, from the deposit until yesterday", () => {
    const deposit = [entry("DEPOSIT", 1_000_000, MONDAY)];

    expect(run(deposit, MONDAY).total).toBe(1_000_000);
    expect(run(deposit, addDays(MONDAY, 1)).total).toBe(1_000_500);
    expect(run(deposit, addDays(MONDAY, 2)).total).toBe(1_001_000);
    // Five days by the next Monday: the weekend yields nothing.
    expect(run(deposit, NEXT_MONDAY).total).toBe(
      Math.round(1_000_000 * 1.0005 ** 5),
    );
  });

  it("applies the percentage to each day's rate", () => {
    const { total } = run([entry("DEPOSIT", 1_000_000, MONDAY)], "2026-03-04", {
      rates: [{ from: "1970-01-01", cdiPercent: 120 }],
    });
    expect(total).toBe(Math.round(1_000_000 * 1.0006 ** 2));
  });

  it("keeps what was yielded before the percentage changed", () => {
    const { total } = run([entry("DEPOSIT", 1_000_000, MONDAY)], "2026-03-06", {
      rates: [
        { from: "1970-01-01", cdiPercent: 100 },
        { from: "2026-03-03", cdiPercent: 200 },
        { from: "2026-03-05", cdiPercent: null },
      ],
    });
    expect(total).toBe(Math.round(1_000_000 * 1.0005 * 1.001 ** 2));
  });

  it("is one line per month, dated when it was last earned", () => {
    const ledger = run(
      [entry("DEPOSIT", 1_000_000, "2026-03-30")],
      "2026-04-02",
    );
    expect(lines(ledger)).toEqual([
      ["DEPOSIT", 1_000_000, "2026-03-30"],
      ["YIELD", 1000, "2026-03-31"],
      ["YIELD", 501, "2026-04-01"],
    ]);
  });

  it("doesn't exist without a rate, whatever the CDI does", () => {
    const ledger = run([entry("DEPOSIT", 1000, MONDAY)], NEXT_MONDAY, {
      rates: [],
      investment: null,
    });
    expect(ledger).toMatchObject({ total: 1000, available: 1000, yielded: 0 });
  });
});

describe("taxes", () => {
  it("only take from the yield, by each deposit's age", () => {
    const ledger = run(
      [
        entry("STARTING", 100_000, "2024-01-02"),
        entry("DEPOSIT", 100_000, "2026-02-02"),
      ],
      NEXT_MONDAY,
    );
    const [old, recent] = ledger.withdrawable;
    const yieldOf = (lot = { net: 0, tax: 0 }) => lot.net + lot.tax - 100_000;

    expect((old?.tax ?? 0) / yieldOf(old)).toBeCloseTo(0.15);
    expect((recent?.tax ?? 0) / yieldOf(recent)).toBeCloseTo(0.225);
    expect(ledger.available).toBeLessThan(ledger.total);
  });

  it("leave on top of what was received, starting with the oldest deposit", () => {
    const start = [
      entry("STARTING", 800_000, "2025-03-10"),
      entry("DEPOSIT", 500_000, "2026-03-09"),
    ];
    const before = run(start, "2026-03-10");
    const after = run(
      [...start, entry("WITHDRAWAL", -100_000, "2026-03-10")],
      "2026-03-10",
    );

    expect(after.withdrawn).toBe(100_000);
    expect(after.taxed).toBeGreaterThan(0);
    expect(after.total).toBe(before.total - 100_000 - after.taxed);
    // What could be taken out drops by exactly what was.
    expect(after.available).toBe(before.available - 100_000);
    expect(after.withdrawable[1]).toEqual(before.withdrawable[1]);
    expect(lines(after).slice(-2)).toEqual([
      ["WITHDRAWAL", -100_000, "2026-03-10"],
      ["TAX", -after.taxed, "2026-03-10"],
    ]);
  });

  it("don't charge for a correction down to less than was deposited", () => {
    const ledger = run(
      [entry("DEPOSIT", 100_000, MONDAY), entry("ADJUSTMENT", -10_000, MONDAY)],
      MONDAY,
    );
    expect(ledger).toMatchObject({ total: 90_000, available: 90_000 });
  });
});

describe("taking money out", () => {
  const deposit = () => entry("STARTING", 777_777, "2025-01-07");

  it("allows exactly what it says is available", () => {
    const { available } = run([deposit()], NEXT_MONDAY);
    const take = (amount: number) =>
      run([deposit(), entry("WITHDRAWAL", -amount, NEXT_MONDAY)], NEXT_MONDAY);

    expect(take(available)).toMatchObject({ overdrawn: false, total: 0 });
    expect(take(available + 2).overdrawn).toBe(true);
  });

  it("notices money that wasn't there yet", () => {
    const early = [
      entry("DEPOSIT", 1000, "2026-03-04"),
      entry("WITHDRAWAL", -500, "2026-03-03"),
    ];
    const sameDay = [
      entry("WITHDRAWAL", -500, "2026-03-04"),
      entry("DEPOSIT", 1000, "2026-03-04"),
    ];
    expect(run(early, NEXT_MONDAY).overdrawn).toBe(true);
    expect(run(sameDay, NEXT_MONDAY).overdrawn).toBe(false);
  });

  it.each([-100, 0, 250])(
    "ends at zero when everything went, %i cents off the estimate",
    (difference) => {
      const { available } = run([deposit()], NEXT_MONDAY);
      const ledger = run(
        [
          deposit(),
          entry("WITHDRAWAL", -(available + difference), NEXT_MONDAY, true),
        ],
        "2026-04-20",
      );
      expect(ledger).toMatchObject({
        total: 0,
        available: 0,
        withdrawn: available + difference,
        overdrawn: false,
      });
    },
  );

  it("keeps what's deposited later on the same day it was emptied", () => {
    const ledger = run(
      [
        entry("DEPOSIT", 1000, MONDAY),
        entry("WITHDRAWAL", -1000, MONDAY, true),
        entry("DEPOSIT", 300, MONDAY),
      ],
      MONDAY,
    );
    expect(ledger).toMatchObject({ total: 300, yielded: 0 });
  });
});

it("always adds up: the history to the total, and the parts to each other", () => {
  // A fixed sequence of made-up histories (a small linear generator).
  let seed = 42;
  const random = (max: number) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2 ** 31;
    return seed % max;
  };
  for (let round = 0; round < 60; round++) {
    const entries = [entry("STARTING", 1 + random(5_000_000), "2025-01-07")];
    let date = "2025-01-07";
    for (let i = 0; i < 25; i++) {
      date = addDays(date, random(30));
      const { available } = run(entries, date);
      const kind = random(4);
      if (kind === 0 && available > 1) {
        entries.push(entry("WITHDRAWAL", -(1 + random(available)), date));
      } else if (kind === 1) {
        entries.push(entry("ADJUSTMENT", random(5000) - 100, date));
      } else if (kind === 2 && available > 0 && random(3) === 0) {
        entries.push(entry("WITHDRAWAL", -available, date, true));
      } else {
        entries.push(entry("DEPOSIT", 1 + random(500_000), date));
      }
    }
    const ledger = run(entries, addDays(date, 40), { rate: 0.050788 });

    const sum = ledger.history.reduce((total, line) => total + line.amount, 0);
    expect(sum).toBe(ledger.total);
    expect(ledger.total).toBe(
      ledger.deposited - ledger.withdrawn - ledger.taxed + ledger.yielded,
    );
    const lots = ledger.withdrawable.reduce((t, l) => t + l.net + l.tax, 0);
    expect(Math.abs(lots - ledger.total)).toBeLessThan(1.5);
    expect(ledger.history.map((line) => line.date)).toEqual(
      ledger.history.map((line) => line.date).sort(),
    );
    expect(Number.isInteger(ledger.available)).toBe(true);
  }
});

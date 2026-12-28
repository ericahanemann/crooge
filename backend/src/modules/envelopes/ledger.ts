import type {
  EnvelopeEntryKind,
  EnvelopeInvestment,
} from "../../generated/prisma/client.ts";
import type { PublishedRate } from "./cdi-source.ts";
import { taxRate } from "./tax.ts";

/** Amounts are in cents, and dates "YYYY-MM-DD". */
export interface LedgerEntry {
  id: string;
  kind: EnvelopeEntryKind;
  /** Signed. */
  amount: number;
  date: string;
  createdAt: Date;
  everything: boolean;
}

export interface LedgerInput {
  entries: LedgerEntry[];
  /** How much of the CDI it yields since each date, in order. */
  rates: { from: string; cdiPercent: number | null }[];
  investment: EnvelopeInvestment | null;
}

export type HistoryKind = EnvelopeEntryKind | "YIELD" | "TAX";

export interface HistoryLine {
  id: string;
  kind: HistoryKind;
  amount: number;
  date: string;
}

export interface Ledger {
  /** Before taxes. */
  total: number;
  /** What would be received by taking everything out now. */
  available: number;
  deposited: number;
  withdrawn: number;
  /** Estimated taxes on what was already taken out. */
  taxed: number;
  yielded: number;
  /** Every deposit still there, in the order they leave: what would be received for it now, and the tax on top. */
  withdrawable: { net: number; tax: number }[];
  /** Oldest first. The lines add up to `total`. */
  history: HistoryLine[];
  /** Something was taken out that wasn't there. */
  overdrawn: boolean;
  /** The most there ever was after an entry. */
  highest: number;
}

/** One deposit, and what it has become. Kept apart because the tax depends on each one's age. */
interface Lot {
  date: string;
  principal: number;
  value: number;
}

/** Half a cent, and a hair for floats: up to here it's rounding, not money. */
const HALF_CENT = 0.500001;

/**
 * Works out everything about an envelope by going through its history day by
 * day. Nothing it returns is stored, so editing an old entry, or a rate that
 * was estimated until the real one came out, is right everywhere at once.
 *
 * Follows how the market does it: the CDI compounds on business days, and
 * the envelope's percentage applies to each day's rate. Money yields from
 * the day it's deposited until the day before it's taken out. Withdrawals
 * use up the oldest deposit first, and their amount is what was received, so
 * the tax leaves the envelope on top of it.
 *
 * Values are floats of cents, only rounded when shown, and the totals are
 * built from the exact entries plus one rounded yield. So without a yield
 * there's nothing to round, and the parts always add up to the total.
 *
 * @param days - the CDI of each business day before `today`, in order
 */
export function replay(
  { entries, rates, investment }: LedgerInput,
  days: PublishedRate[],
  today: string,
): Ledger {
  const sorted = sortEntries(entries);
  // The browser's date can be a day ahead of Brazil's.
  const lastDate = sorted.at(-1)?.date ?? today;
  const now = lastDate > today ? lastDate : today;

  let lots: Lot[] = [];
  const history: HistoryLine[] = [];
  let deposited = 0;
  let withdrawn = 0;
  let taxed = 0;
  let adjusted = 0;
  let accrued = 0;
  let accruedShown = 0;
  let openMonth: { month: string; lastDate: string } | null = null;
  let overdrawn = false;
  let highest = 0;

  const value = () => lots.reduce((sum, lot) => sum + lot.value, 0);
  const lotTax = (lot: Lot, date: string) =>
    Math.max(lot.value - lot.principal, 0) *
    taxRate(investment, lot.date, date);

  /** The yield is one line per month, closed when something is earned in another. */
  function closeMonth() {
    if (!openMonth) return;
    // The difference of two rounded running totals, so that the lines add up
    // to the rounded sum instead of each being off by its own fraction.
    const amount = Math.round(accrued) - accruedShown;
    if (amount !== 0) {
      history.push({
        id: `yield-${openMonth.month}`,
        kind: "YIELD",
        amount,
        date: openMonth.lastDate,
      });
      accruedShown += amount;
    }
    openMonth = null;
  }

  function accrue(amount: number, date: string) {
    const month = date.slice(0, 7);
    if (openMonth && openMonth.month !== month) closeMonth();
    openMonth = { month, lastDate: date };
    accrued += amount;
  }

  /** For fractions of a cent: they keep the totals adding up, but aren't earned on any day, so they don't move a month's line. */
  function accrueRounding(amount: number, date: string) {
    if (openMonth) accrued += amount;
    else accrue(amount, date);
  }

  function adjust({ amount, date }: LedgerEntry) {
    const before = value();
    const after = before + amount;
    if (after < -HALF_CENT) overdrawn = true;
    adjusted += amount;
    if (before < HALF_CENT) {
      if (amount > 0) lots.push({ date, principal: 0, value: amount });
      return;
    }
    // Nobody knows which deposit the difference came from.
    const scale = Math.max(after, 0) / before;
    for (const lot of lots) lot.value *= scale;
  }

  function withdraw({ id, amount, date, everything }: LedgerEntry) {
    const received = -amount;
    let tax = 0;
    let missing = received;

    if (everything) {
      const before = value();
      if (before < HALF_CENT) overdrawn = true;
      for (const lot of lots) tax += lotTax(lot, date);
      // What the estimate got wrong is part of what the money yielded.
      accrue(received + tax - before, date);
      lots = [];
      missing = 0;
    }
    while (missing > 0) {
      const lot = lots[0];
      if (!lot) break;
      const wholeTax = lotTax(lot, date);
      const net = lot.value - wholeTax;
      if (net <= missing) {
        missing -= net;
        tax += wholeTax;
        lots.shift();
        continue;
      }
      const part = missing / net;
      tax += wholeTax * part;
      lot.value -= missing + wholeTax * part;
      lot.principal *= 1 - part;
      missing = 0;
    }
    if (missing > HALF_CENT) overdrawn = true;

    withdrawn += received;
    history.push({ id, kind: "WITHDRAWAL", amount, date });
    const roundedTax = Math.round(tax);
    taxed += roundedTax;
    if (tax !== 0 || missing > 0) {
      accrueRounding(missing + roundedTax - tax, date);
    }
    if (roundedTax !== 0) {
      history.push({ id: `tax-${id}`, kind: "TAX", amount: -roundedTax, date });
    }
  }

  function apply(entry: LedgerEntry) {
    const { id, kind, amount, date } = entry;
    if (kind === "WITHDRAWAL") {
      withdraw(entry);
      return;
    }
    if (kind === "ADJUSTMENT") {
      adjust(entry);
    } else {
      deposited += amount;
      lots.push({ date, principal: amount, value: amount });
    }
    history.push({ id, kind, amount, date });
    highest = Math.max(highest, value());
  }

  let nextEntry = 0;
  function applyUntil(date: string) {
    for (; nextEntry < sorted.length; nextEntry++) {
      const entry = sorted[nextEntry] as LedgerEntry;
      if (entry.date > date) return;
      apply(entry);
    }
  }

  let rateIndex = -1;
  if (rates.some((rate) => rate.cdiPercent !== null)) {
    for (const day of days) {
      applyUntil(day.date);
      while ((rates[rateIndex + 1]?.from ?? "9999") <= day.date) rateIndex++;
      const percent = rates[rateIndex]?.cdiPercent;
      if (!percent || lots.length === 0) continue;
      const factor = (day.rate / 100) * (percent / 100);
      let earned = 0;
      for (const lot of lots) {
        const gain = lot.value * factor;
        lot.value += gain;
        earned += gain;
      }
      accrue(earned, day.date);
    }
  }
  applyUntil(now);
  closeMonth();

  const yielded = adjusted + Math.round(accrued);
  const total = deposited - withdrawn - taxed + yielded;
  const withdrawable = lots
    .map((lot) => {
      const tax = lotTax(lot, now);
      return { net: lot.value - tax, tax };
    })
    .filter(({ net, tax }) => net + tax >= HALF_CENT);
  const net = withdrawable.reduce((sum, lot) => sum + lot.net, 0);
  return {
    total,
    // Taking out exactly this leaves nothing: `withdraw` lets the rounding
    // pass.
    available: Math.min(Math.round(net), total),
    deposited,
    withdrawn,
    taxed,
    yielded,
    withdrawable,
    history: sortHistory(history),
    overdrawn,
    highest,
  };
}

/**
 * What `replay` would have said the total was on the morning of `date`:
 * everything until the day before, that day's yield included.
 */
export function totalBefore(
  date: string,
  input: LedgerInput,
  days: PublishedRate[],
): number {
  const entries = input.entries.filter((entry) => entry.date < date);
  if (entries.length === 0) return 0;
  return replay(
    { ...input, entries },
    days.filter((day) => day.date < date),
    date,
  ).total;
}

/**
 * By date, then deposits before the rest: people don't record the time, so a
 * withdrawal typed before that day's deposit isn't a mistake. Except around
 * taking everything out, where before or after makes all the difference, so
 * there the order they were typed in counts.
 */
function sortEntries(entries: LedgerEntry[]): LedgerEntry[] {
  const emptyings = entries.filter((entry) => entry.everything);
  const isDeposit = (entry: LedgerEntry) =>
    entry.kind === "STARTING" || entry.kind === "DEPOSIT";
  const keyed = entries.map((entry) => {
    const time = entry.createdAt.getTime();
    const emptiedBefore = emptyings.filter(
      (other) =>
        other.date === entry.date &&
        other !== entry &&
        other.createdAt.getTime() < time,
    ).length;
    const order = isDeposit(entry) ? 0 : entry.everything ? 2 : 1;
    // Same timestamp: written together, the correction before what it allows.
    const kind = entry.kind === "ADJUSTMENT" ? 0 : 1;
    return { entry, keys: [emptiedBefore, order, time, kind] };
  });
  return keyed
    .sort((a, b) => {
      if (a.entry.date !== b.entry.date) {
        return a.entry.date < b.entry.date ? -1 : 1;
      }
      const index = a.keys.findIndex((key, i) => key !== b.keys[i]);
      return index < 0 ? 0 : (a.keys[index] ?? 0) - (b.keys[index] ?? 0);
    })
    .map(({ entry }) => entry);
}

/** A month's yield is only known, and added, after entries that came later than its last day. */
function sortHistory(history: HistoryLine[]): HistoryLine[] {
  return history
    .map((line, index) => ({ line, index }))
    .sort((a, b) =>
      a.line.date === b.line.date
        ? a.index - b.index
        : a.line.date < b.line.date
          ? -1
          : 1,
    )
    .map(({ line }) => line);
}

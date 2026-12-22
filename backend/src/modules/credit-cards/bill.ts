import type { CreditCard, Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import {
  type CardSchedule,
  cycleDateFilter,
  getCycleForDate,
} from "./billing-cycle.ts";

type DbClient = Prisma.TransactionClient | typeof prisma;

/** A cycle's purchase window, as returned by `cycleDateFilter`. */
type CycleWindow = { gte: Date; lt: Date };

/**
 * A bill's amount is always computed from its transactions rather than
 * stored, so it can never drift out of sync. Accepts an optional `client`
 * (a `$transaction` callback's `tx`) so callers recomputing mid-transaction
 * — e.g. `update-transaction.ts` re-checking available credit right after
 * writing the edited row — see their own uncommitted write; defaults to the
 * global client for ordinary reads.
 */
export async function getBillAmount(
  creditCardId: string,
  window: CycleWindow,
  client: DbClient = prisma,
): Promise<number> {
  const aggregate = await client.transaction.aggregate({
    _sum: { amount: true },
    where: { creditCardId, date: window },
  });

  return Number(aggregate._sum.amount ?? 0);
}

/**
 * `getBillAmount` for many of one card's bills in a single query instead of
 * one per bill: fetches every transaction across the combined date range,
 * then sums each bill's own window in memory (in integer cents, so the
 * totals match what a SQL SUM over `Decimal(12,2)` would return). Results
 * are in the same order as `windows`.
 */
export async function getBillAmounts(
  creditCardId: string,
  windows: CycleWindow[],
  client: DbClient = prisma,
): Promise<number[]> {
  if (windows.length === 0) return [];

  const earliest = Math.min(...windows.map((w) => w.gte.getTime()));
  const latest = Math.max(...windows.map((w) => w.lt.getTime()));

  const rows = await client.transaction.findMany({
    where: {
      creditCardId,
      date: { gte: new Date(earliest), lt: new Date(latest) },
    },
    select: { date: true, amount: true },
  });

  return sumByWindow(rows, windows);
}

/**
 * The in-memory half of `getBillAmounts`: sums already-fetched transaction
 * rows into each window, in integer cents so the totals match what a SQL
 * SUM over `Decimal(12,2)` would return. For callers that fetch one card's
 * (or several cards') rows themselves in a single query.
 */
export function sumByWindow(
  rows: { date: Date; amount: { toString(): string } | number }[],
  windows: CycleWindow[],
): number[] {
  return windows.map((window) => {
    let cents = 0;
    for (const row of rows) {
      if (row.date >= window.gte && row.date < window.lt) {
        cents += Math.round(Number(row.amount) * 100);
      }
    }
    return cents / 100;
  });
}

/**
 * "current" means exactly the cycle open today — never more than one bill
 * at a time. An unpaid bill that closed before today's cycle is "overdue"
 * rather than "current": conflating the two let a stale unpaid bill from
 * months ago outrank the real current cycle wherever callers do
 * `bills.find((b) => b.status === "current")`.
 */
export function billStatus(
  bill: { paidAt: Date | null; cycleMonth: string },
  currentCycleMonth: string,
): "paid" | "overdue" | "current" | "future" {
  if (bill.paidAt) return "paid";
  if (bill.cycleMonth === currentCycleMonth) return "current";
  return bill.cycleMonth > currentCycleMonth ? "future" : "overdue";
}

/** `limit` minus whatever's outstanding on the currently open cycle (0 if that cycle's bill is already paid off). */
export function availableCredit(
  limit: CreditCard["limit"] | number,
  currentBill: { paidAt: Date | null } | null,
  currentAmount: number,
): number {
  return Number(limit) - (currentBill?.paidAt ? 0 : currentAmount);
}

/**
 * `availableCredit` for a card, fetching what it needs. See `getBillAmount`
 * re: the optional `client`. The bill lookup and the amount sum run in
 * parallel rather than skipping the sum for a paid bill: one round trip
 * instead of two on every call, for a cheap indexed aggregate whose result
 * is occasionally unused. A caller that already has the current bill row
 * and amount (`GET /credit-cards/:id`) should call `availableCredit`
 * directly instead of fetching both again.
 */
export async function getAvailableCredit(
  card: Pick<CreditCard, "id" | "limit">,
  schedules: CardSchedule[],
  client: DbClient = prisma,
): Promise<number> {
  const { cycleMonth } = getCycleForDate(schedules, new Date());

  const [bill, amount] = await Promise.all([
    client.creditCardBill.findUnique({
      where: { creditCardId_cycleMonth: { creditCardId: card.id, cycleMonth } },
    }),
    getBillAmount(card.id, cycleDateFilter(schedules, cycleMonth), client),
  ]);

  return availableCredit(card.limit, bill, amount);
}

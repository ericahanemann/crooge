import type { Prisma } from "../../generated/prisma/client.ts";

export interface BillingCycle {
  cycleMonth: string;
  closingDate: Date;
  dueDate: Date;
}

/** One entry of a card's schedule history — a `CreditCardSchedule` row, see `schema.prisma`. */
export interface CardSchedule {
  effectiveFrom: string;
  closingDay: number;
  dueDay: number;
}

/** `effectiveFrom` of a card's first schedule — sorts before every real "YYYY-MM" cycle key. */
export const SCHEDULE_START = "0000-01";

/** Prisma `include`/`select` fragment loading a card's schedule history in the shape `cardSchedules` expects. */
export const schedulesInclude = {
  schedules: {
    select: { effectiveFrom: true, closingDay: true, dueDay: true },
    orderBy: { effectiveFrom: "asc" },
  },
} satisfies Prisma.CreditCardInclude;

/**
 * A card's schedule history, oldest first. A card with no `CreditCardSchedule`
 * rows (or loaded without them) falls back to its own `closingDay`/`dueDay`
 * for every cycle — which is exactly right for a card that's never had its
 * schedule changed.
 */
export function cardSchedules(card: {
  closingDay: number;
  dueDay: number;
  schedules?: CardSchedule[];
}): CardSchedule[] {
  if (card.schedules && card.schedules.length > 0) {
    return [...card.schedules].sort((a, b) =>
      a.effectiveFrom.localeCompare(b.effectiveFrom),
    );
  }
  return [
    {
      effectiveFrom: SCHEDULE_START,
      closingDay: card.closingDay,
      dueDay: card.dueDay,
    },
  ];
}

/** The schedule in effect for `cycleMonth`: the latest one starting on or before it, or the earliest one for cycles predating the whole history. */
function scheduleFor(
  schedules: CardSchedule[],
  cycleMonth: string,
): CardSchedule {
  const [first] = schedules;
  if (!first) throw new Error("a card always has at least one schedule");
  let found = first;
  for (const schedule of schedules) {
    if (schedule.effectiveFrom > cycleMonth) break;
    found = schedule;
  }
  return found;
}

export function shiftCycleMonth(cycleMonth: string, delta: number): string {
  const [year, month] = cycleMonth.split("-").map(Number) as [number, number];
  const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
  return shifted.toISOString().slice(0, 7);
}

/**
 * Whether `dueDay` falls in the same calendar month as `closingDay`, or the
 * month after. Inferred from the day numbers alone (no separate field):
 * `dueDay > closingDay` means the due date is later in the same month
 * (e.g. closes the 4th, due the 11th); otherwise it's the analogous day of
 * the next month (e.g. closes the 20th, due the 10th). This covers the
 * common real-world patterns; it would only misfire for a due date 2+
 * months after closing, which issuers don't do in practice.
 */
function dueDateForClosing(
  closingDate: Date,
  closingDay: number,
  dueDay: number,
): Date {
  const sameMonth = dueDay > closingDay;
  let dueMonthIndex = closingDate.getUTCMonth() + (sameMonth ? 0 : 1);
  let dueYear = closingDate.getUTCFullYear();
  if (dueMonthIndex > 11) {
    dueMonthIndex = 0;
    dueYear += 1;
  }
  return new Date(Date.UTC(dueYear, dueMonthIndex, dueDay));
}

/** Closing/due dates of an already-keyed cycle, under whichever schedule was in effect for it. */
export function datesForCycleMonth(
  schedules: CardSchedule[],
  cycleMonth: string,
): { closingDate: Date; dueDate: Date } {
  const { closingDay, dueDay } = scheduleFor(schedules, cycleMonth);
  const [year, month] = cycleMonth.split("-").map(Number) as [number, number];
  const closingDate = new Date(Date.UTC(year, month - 1, closingDay));
  const dueDate = dueDateForClosing(closingDate, closingDay, dueDay);
  return { closingDate, dueDate };
}

/**
 * A purchase made before its month's closing date belongs to the cycle that
 * closes that month; made on or after it, the cycle has already closed for
 * the day, so it rolls into next month's cycle. `cycleMonth` is keyed by the
 * closing month (this becomes the API's `CreditCardBill.month` field).
 */
export function getCycleForDate(
  schedules: CardSchedule[],
  date: Date,
): BillingCycle {
  const sameMonth = date.toISOString().slice(0, 7);
  const sameMonthDates = datesForCycleMonth(schedules, sameMonth);
  if (date < sameMonthDates.closingDate) {
    return { cycleMonth: sameMonth, ...sameMonthDates };
  }

  const nextMonth = shiftCycleMonth(sameMonth, 1);
  return {
    cycleMonth: nextMonth,
    ...datesForCycleMonth(schedules, nextMonth),
  };
}

/**
 * Prisma `date` filter for the transactions belonging to `cycleMonth`: from
 * the previous cycle's closing date (inclusive) up to this one's
 * (exclusive), each under its own schedule — so a cycle straddling a
 * schedule change is shorter or longer than a month rather than leaving a
 * gap or overlapping its neighbour. Must agree with `getCycleForDate`, which
 * rolls a purchase made on the closing day itself into the next cycle —
 * every query that windows a cycle goes through here so the two can't drift
 * apart again.
 */
export function cycleDateFilter(
  schedules: CardSchedule[],
  cycleMonth: string,
): { gte: Date; lt: Date } {
  const previous = datesForCycleMonth(
    schedules,
    shiftCycleMonth(cycleMonth, -1),
  );
  const current = datesForCycleMonth(schedules, cycleMonth);
  return { gte: previous.closingDate, lt: current.closingDate };
}

/**
 * The first cycle an edited closing day applies to: the currently open
 * cycle, if it would still be open under the new closing day — otherwise
 * the one after it, so an edit never retroactively closes a cycle that's
 * open right now. Every cycle before this one keeps the schedule it had.
 */
export function firstCycleForNewSchedule(
  schedules: CardSchedule[],
  closingDay: number,
  now: Date,
): string {
  const { cycleMonth } = getCycleForDate(schedules, now);
  const [year, month] = cycleMonth.split("-").map(Number) as [number, number];
  const newClosingDate = new Date(Date.UTC(year, month - 1, closingDay));
  return now < newClosingDate ? cycleMonth : shiftCycleMonth(cycleMonth, 1);
}

/** Upserts the `CreditCardBill` row for whichever cycle `date` falls into, so it always exists to hold `paidAt`/`paidAmount`. */
export async function ensureBill(
  tx: Prisma.TransactionClient,
  creditCardId: string,
  schedules: CardSchedule[],
  date: Date,
) {
  const { cycleMonth, closingDate, dueDate } = getCycleForDate(schedules, date);

  return tx.creditCardBill.upsert({
    where: { creditCardId_cycleMonth: { creditCardId, cycleMonth } },
    update: {},
    create: { creditCardId, cycleMonth, closingDate, dueDate },
  });
}

/**
 * `ensureBill` for many dates in one round trip — a single insert that skips
 * cycles already on file. Interactive transactions time out after 5s, and
 * against a remote database one upsert per installment was enough to blow
 * through that on a 12-installment purchase.
 */
export async function ensureBills(
  tx: Prisma.TransactionClient,
  creditCardId: string,
  schedules: CardSchedule[],
  dates: Date[],
) {
  const cycles = new Map<string, BillingCycle>();
  for (const date of dates) {
    const cycle = getCycleForDate(schedules, date);
    cycles.set(cycle.cycleMonth, cycle);
  }

  await tx.creditCardBill.createMany({
    data: [...cycles.values()].map(({ cycleMonth, closingDate, dueDate }) => ({
      creditCardId,
      cycleMonth,
      closingDate,
      dueDate,
    })),
    skipDuplicates: true,
  });
}

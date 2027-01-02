import type { RecurringFrequency } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import {
  type CardSchedule,
  cardSchedules,
  getCycleForDate,
  schedulesInclude,
  shiftCycleMonth,
} from "../credit-cards/billing-cycle.ts";
import { toCents } from "../shared-expenses/split.ts";
import { occurrenceInRange } from "../transactions/generate-occurrences.ts";
import { monthRange, monthsInRange } from "../transactions/month-range.ts";

/** The current month and the ones after it. */
const MONTHS = 6;
/** A card purchase is paid at most this many months later: its bill closes by the next month, and is due by the one after. */
const MAX_MONTHS_TO_PAY = 2;

/** What a month's commitments are made of. */
type CommitmentKind = "recurring" | "cardBills" | "installments";

export interface CommitmentsInput {
  /** "YYYY-MM" */
  currentMonth: string;
  /** Archived ones included: their installments are still due. */
  cards: { id: string; schedules: CardSchedule[] }[];
  series: {
    cents: number;
    frequency: RecurringFrequency;
    creditCardId: string | null;
    startDate: Date;
    endDate: Date | null;
  }[];
  /** Everything bought on a card, and the installments paid without one. Not the recurring expenses. */
  purchases: {
    description: string;
    cents: number;
    date: Date;
    /** Shared by the installments of one purchase. */
    groupId: string | null;
    creditCardId: string | null;
  }[];
  /** Bills whose money has already left the account, which isn't always in the month they were due. */
  settledBills: {
    creditCardId: string;
    cycleMonth: string;
    cents: number;
    date: Date;
  }[];
}

export type MonthCommitments = { month: string } & Record<
  CommitmentKind,
  number
>;

/** The next time something bought in installments is paid off. */
export interface Release {
  /** The first month without it. */
  month: string;
  cents: number;
  /** What was paid off, the most expensive first. */
  descriptions: string[];
}

export interface Commitments {
  /** Oldest first, in cents. */
  months: MonthCommitments[];
  release?: Release;
}

/** A purchase in installments, going by the last one. */
interface Plan {
  lastMonth: string;
  cents: number;
  description: string;
}

const monthOf = (date: Date) => date.toISOString().slice(0, 7);

const lastMonthOf = (currentMonth: string) =>
  shiftCycleMonth(currentMonth, MONTHS - 1);

/** The oldest day whose card purchases can still be due. */
const cardPurchasesFrom = (currentMonth: string) =>
  monthRange(shiftCycleMonth(currentMonth, -MAX_MONTHS_TO_PAY)).start;

/**
 * How much of each of the next months is gone before anything is bought:
 * recurring expenses, card bills and installments, each in the month its
 * money leaves the account. Full amounts, because that's what leaves it even
 * when friends owe a part.
 *
 * Recurring expenses are worked out from their rule, not from the rows it
 * creates, so looking six months ahead doesn't have to write any. The two
 * always agree: a series' amount and dates can't be edited, and cancelling
 * it sets its `endDate`.
 */
export function planCommitments({
  currentMonth,
  cards,
  series,
  purchases,
  settledBills,
}: CommitmentsInput): Commitments {
  const months = Array.from({ length: MONTHS }, (_, i) => ({
    month: shiftCycleMonth(currentMonth, i),
    recurring: 0,
    cardBills: 0,
    installments: 0,
  }));
  const byMonth = new Map(months.map((month) => [month.month, month]));
  const commit = (month: string, kind: CommitmentKind, cents: number) => {
    const found = byMonth.get(month);
    if (found) found[kind] += cents;
  };

  const schedules = new Map(cards.map((card) => [card.id, card.schedules]));
  const settledIn = new Map(
    settledBills.map(({ creditCardId, cycleMonth, date }) => [
      `${creditCardId}:${cycleMonth}`,
      monthOf(date),
    ]),
  );

  /** Adds a purchase to the bill it's on, and says which month that is paid in. */
  function charge(creditCardId: string, date: Date, cents: number) {
    const { cycleMonth, dueDate } = getCycleForDate(
      schedules.get(creditCardId) ?? [],
      date,
    );
    // A settled bill is already in, for what was really paid.
    const settledMonth = settledIn.get(`${creditCardId}:${cycleMonth}`);
    if (settledMonth) return settledMonth;
    const month = monthOf(dueDate);
    commit(month, "cardBills", cents);
    return month;
  }

  for (const { date, cents } of settledBills) {
    commit(monthOf(date), "cardBills", cents);
  }

  const plans = new Map<string, Plan>();
  for (const purchase of purchases) {
    const { creditCardId, date, cents, groupId, description } = purchase;
    const month = creditCardId
      ? charge(creditCardId, date, cents)
      : monthOf(date);
    if (!creditCardId) commit(month, "installments", cents);
    if (groupId && month > (plans.get(groupId)?.lastMonth ?? "")) {
      plans.set(groupId, { lastMonth: month, cents, description });
    }
  }

  const { end } = monthRange(lastMonthOf(currentMonth));
  for (const range of monthsInRange(cardPurchasesFrom(currentMonth), end)) {
    for (const rule of series) {
      const { startDate, endDate, frequency, creditCardId, cents } = rule;
      const date = occurrenceInRange(
        startDate,
        frequency,
        range.start,
        range.end,
      );
      if (!date || (endDate && date >= endDate)) continue;
      if (creditCardId) charge(creditCardId, date, cents);
      else commit(monthOf(date), "recurring", cents);
    }
  }

  return { months, release: nextRelease([...plans.values()], currentMonth) };
}

/** The first month in which a purchase paid in installments is over, with every other one that ends along with it. */
function nextRelease(plans: Plan[], currentMonth: string): Release | undefined {
  const last = lastMonthOf(currentMonth);
  const [ending] = plans
    .map(({ lastMonth }) => lastMonth)
    .filter((month) => month >= currentMonth && month <= last)
    .sort();
  if (!ending) return undefined;

  const over = plans
    .filter(({ lastMonth }) => lastMonth === ending)
    .sort((a, b) => b.cents - a.cents);
  return {
    month: shiftCycleMonth(ending, 1),
    cents: over.reduce((sum, { cents }) => sum + cents, 0),
    descriptions: over.map(({ description }) => description),
  };
}

/** `planCommitments` for a user, in a fixed number of queries. */
export async function loadCommitments(
  userId: string,
  currentMonth: string,
): Promise<Commitments> {
  const { start } = monthRange(currentMonth);
  const cardsFrom = cardPurchasesFrom(currentMonth);
  // One month further than what's shown, to tell a purchase that is paid off
  // in the last month from one that goes on after it.
  const { end } = monthRange(shiftCycleMonth(currentMonth, MONTHS));

  const [cards, series, purchases, settledBills] = await Promise.all([
    prisma.creditCard.findMany({
      where: { userId },
      select: { id: true, closingDay: true, dueDay: true, ...schedulesInclude },
    }),
    prisma.recurringSeries.findMany({
      where: {
        userId,
        startDate: { lt: end },
        OR: [{ endDate: null }, { endDate: { gt: cardsFrom } }],
      },
    }),
    prisma.transaction.findMany({
      where: {
        userId,
        type: "EXPENSE",
        recurringSeriesId: null,
        OR: [
          { creditCardId: { not: null }, date: { gte: cardsFrom, lt: end } },
          {
            creditCardId: null,
            timing: "INSTALLMENT",
            date: { gte: start, lt: end },
          },
        ],
      },
      select: {
        description: true,
        amount: true,
        date: true,
        groupId: true,
        creditCardId: true,
      },
    }),
    prisma.creditCardBill.findMany({
      where: {
        creditCard: { userId },
        // Either date can be the first one: paid early, or after it was due.
        OR: [
          { dueDate: { gte: start }, transaction: { isNot: null } },
          { transaction: { date: { gte: start } } },
        ],
      },
      select: {
        creditCardId: true,
        cycleMonth: true,
        transaction: { select: { amount: true, date: true } },
      },
    }),
  ]);

  return planCommitments({
    currentMonth,
    cards: cards.map((card) => ({
      id: card.id,
      schedules: cardSchedules(card),
    })),
    series: series.map(({ amount, ...rule }) => ({
      ...rule,
      cents: toCents(amount),
    })),
    purchases: purchases.map(({ amount, ...purchase }) => ({
      ...purchase,
      cents: toCents(amount),
    })),
    settledBills: settledBills.flatMap(({ transaction, ...bill }) =>
      transaction
        ? {
            ...bill,
            cents: toCents(transaction.amount),
            date: transaction.date,
          }
        : [],
    ),
  });
}

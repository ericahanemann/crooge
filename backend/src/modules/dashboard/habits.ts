import { addDays } from "../envelopes/calendar.ts";
import type { OwnExpense } from "../transactions/own-expenses.ts";
import { MIN_MONTHS, median } from "../transactions/typical-spending.ts";

/** Before this much of the month has gone by, one trip to the supermarket looks like a habit. */
const FIRST_WEEK = 7;

/** A category is only off its usual when it's off by this much of it... */
const MIN_SHARE_OF_USUAL = 0.2;
/** ...and by this much of a typical month's spending, or twice nothing would count. */
const MIN_SHARE_OF_SPENDING = 0.02;
const MAX_CATEGORIES = 3;

const sum = (expenses: OwnExpense[]) =>
  expenses.reduce((total, { cents }) => total + cents, 0);

/** This month next to the past ones, each only up to today's day of the month. */
export interface MonthsSoFar {
  current: OwnExpense[];
  /** One list per month the app was used in, empty if nothing was spent by this day. */
  past: OwnExpense[][];
}

/**
 * Undefined when there's nothing to compare: in the first week of the month,
 * or without enough months of history.
 *
 * @param expenses - the past months and the current one
 * @param today - "YYYY-MM-DD"
 */
export function monthsSoFar(
  expenses: OwnExpense[],
  today: string,
): MonthsSoFar | undefined {
  const day = today.slice(8);
  if (Number(day) <= FIRST_WEEK) return undefined;

  // On the last day the month is over, so the 31st counts next to a 30th.
  const isLastDay = addDays(today, 1).slice(8) === "01";
  const soFar = ({ date }: OwnExpense) => isLastDay || date.slice(8) <= day;

  const { [today.slice(0, 7)]: current = [], ...past } = Object.groupBy(
    expenses,
    ({ date }) => date.slice(0, 7),
  ) as Record<string, OwnExpense[]>;
  const pastMonths = Object.values(past);
  if (pastMonths.length < MIN_MONTHS) return undefined;
  return {
    current: current.filter(soFar),
    past: pastMonths.map((month) => month.filter(soFar)),
  };
}

export interface CategoryOffUsual {
  category: string;
  /** This month, in cents. */
  cents: number;
  usualCents: number;
}

/**
 * The categories furthest from what the user usually spends on them by this
 * day, above or below, the furthest first.
 *
 * @param typicalMonth - what a whole month costs the user, in cents
 */
export function categoriesOffUsual(
  { current, past }: MonthsSoFar,
  typicalMonth: number,
): CategoryOffUsual[] {
  const categories = new Set(
    [current, ...past].flat().map(({ category }) => category),
  );
  const difference = ({ cents, usualCents }: CategoryOffUsual) =>
    Math.abs(cents - usualCents);

  return [...categories]
    .map((category) => {
      const spentIn = (month: OwnExpense[]) =>
        sum(month.filter((expense) => expense.category === category));
      return {
        category,
        cents: spentIn(current),
        usualCents: median(past.map(spentIn)),
      };
    })
    .filter(
      (found) =>
        difference(found) >= found.usualCents * MIN_SHARE_OF_USUAL &&
        difference(found) >= typicalMonth * MIN_SHARE_OF_SPENDING,
    )
    .sort((a, b) => difference(b) - difference(a))
    .slice(0, MAX_CATEGORIES);
}

/** Chosen and paid one at a time. An installment is small because it was split, and a subscription isn't a purchase. */
const isPurchase = ({ timing }: OwnExpense) => timing === "ONE_TIME";

/**
 * Below what a purchase counts as small, in cents: the cheaper half of the
 * user's own, rounded to one digit (3.750 becomes 4.000) to be easy to
 * remember. Undefined without any.
 *
 * @param history - past months
 */
export function smallPurchaseLimit(history: OwnExpense[]): number | undefined {
  const middle = median(history.filter(isPurchase).map(({ cents }) => cents));
  if (middle === 0) return undefined;
  const unit = 10 ** (String(middle).length - 1);
  return Math.round(middle / unit) * unit;
}

export interface SmallPurchases {
  count: number;
  cents: number;
  /** Each one cost less than this. */
  limit: number;
  /** What they usually add up to by this day. */
  usualCents: number;
}

/** What the small purchases add up to. Undefined unless it's more than usual: most months, it isn't news. */
export function smallPurchases(
  { current, past }: MonthsSoFar,
  limit: number,
): SmallPurchases | undefined {
  const isSmall = (expense: OwnExpense) =>
    isPurchase(expense) && expense.cents < limit;
  const small = current.filter(isSmall);
  const cents = sum(small);
  const usualCents = median(past.map((month) => sum(month.filter(isSmall))));
  if (usualCents === 0 || cents <= usualCents) return undefined;
  return { count: small.length, cents, limit, usualCents };
}

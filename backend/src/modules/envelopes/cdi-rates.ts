import { prisma } from "../../lib/prisma.ts";
import { Sentry } from "../../lib/sentry.ts";
import { addDays, businessDays, isBusinessDay, isoDate } from "./calendar.ts";
import {
  CdiUnavailableError,
  fetchCdiRates,
  type PublishedRate,
} from "./cdi-source.ts";

/** Between two requests to the API. Yesterday's rate comes out at some point today, and an API that's down shouldn't slow every page down. */
const RETRY_MS = 10 * 60_000;

/** After the API's firewall refused us. Asking every few minutes changes nothing, and each refusal used to reach Sentry. */
const BLOCKED_RETRY_MS = 6 * 60 * 60_000;

/**
 * How many published days can be missing before it's worth telling someone.
 * One is normal (yesterday's comes out during the day), and until then the
 * last known rate is a close guess: the rate only changes when the Central
 * Bank's committee meets.
 */
const STALE_BUSINESS_DAYS = 3;

/** Always covered, so that there's a current rate to show even when nothing has yielded yet. Longer than any run of holidays. */
const RECENT_DAYS = 14;

let retryAt = 0;

/** For tests: the process remembers failed attempts, the database they reset doesn't. */
export function forgetCdiAttempts(): void {
  retryAt = 0;
}

/** The first business day of the real. Money dated before that yields from here. */
const FIRST_DAY = "1994-07-04";

export interface CdiRates {
  /** One per business day, in order, up to yesterday. The newest ones may be estimates. */
  days: PublishedRate[];
  /** The current rate as people know it, in percent per year. Undefined when some rate is missing, and with it part of the yield. */
  annualPercent?: number;
}

/**
 * The CDI from `from` until yesterday (a day's rate is earned by the next
 * morning). New rates are copied to the database when someone needs them,
 * the same "on the next read" approach as recurring transactions, so there's
 * no scheduled job to run or to notice when it stops.
 *
 * Not for use inside a database transaction: it may wait for the network.
 */
export async function getCdiRates(
  from: string,
  today: string,
): Promise<CdiRates> {
  const recent = addDays(today, -RECENT_DAYS);
  const oldest = from < recent ? from : recent;
  const start = oldest < FIRST_DAY ? FIRST_DAY : oldest;
  await copyNewRates(start, today);

  const rows = await prisma.cdiRate.findMany({
    where: { date: { gte: new Date(start), lt: new Date(today) } },
    orderBy: { date: "asc" },
  });
  const days = rows.map((row) => ({
    date: isoDate(row.date),
    rate: Number(row.rate),
  }));
  const first = days[0];
  const latest = days.at(-1);
  if (!first || !latest || hasBusinessDay(start, first.date)) return { days };

  // Until a day is published, the best guess is that nothing changed: the
  // rate only moves when the Central Bank's committee meets.
  const unpublished = businessDays(addDays(latest.date, 1), today);
  return {
    days: [...days, ...unpublished.map((date) => ({ ...latest, date }))],
    annualPercent: annualPercent(latest.rate),
  };
}

/** 252 business days is the market's year. */
const annualPercent = (dailyPercent: number): number =>
  Math.round(((1 + dailyPercent / 100) ** 252 - 1) * 10_000) / 100;

function hasBusinessDay(from: string, until: string): boolean {
  for (let date = from; date < until; date = addDays(date, 1)) {
    if (isBusinessDay(date)) return true;
  }
  return false;
}

/** The migration that created the table filled it with every rate until then, so what's missing is only ever after the last one. */
async function copyNewRates(from: string, today: string): Promise<void> {
  const { _max } = await prisma.cdiRate.aggregate({ _max: { date: true } });
  const next = _max.date ? addDays(isoDate(_max.date), 1) : from;
  if (hasBusinessDay(next, today)) await copyRates(next, today);
}

/** Copies a range, `until` not included. Never throws: whoever asked goes on with the rates there are. */
async function copyRates(from: string, until: string): Promise<void> {
  const now = Date.now();
  if (now < retryAt) return;
  retryAt = now + RETRY_MS;
  try {
    const rates = await fetchCdiRates(from, addDays(until, -1));
    await prisma.cdiRate.createMany({
      data: rates.map(({ date, rate }) => ({ date: new Date(date), rate })),
      // Two requests may have asked for the same ones.
      skipDuplicates: true,
    });
  } catch (error) {
    if (error instanceof CdiUnavailableError && error.blocked) {
      retryAt = now + BLOCKED_RETRY_MS;
    }
    const missing = businessDays(from, until).length;
    if (missing <= STALE_BUSINESS_DAYS) {
      console.warn(`CDI rates not copied, ${missing} day(s) behind:`, error);
      return;
    }
    Sentry.captureException(error, {
      // One issue however the message varies, so it can be muted or followed.
      fingerprint: ["cdi-rates-unavailable"],
      tags: { cdiMissingDays: missing },
    });
  }
}

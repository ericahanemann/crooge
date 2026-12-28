/** Dates here are "YYYY-MM-DD", which sorts as text and has no time zone to get wrong. */

const DAY_MS = 86_400_000;

export const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

export const addDays = (date: string, days: number): string =>
  isoDate(new Date(Date.parse(date) + days * DAY_MS));

export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);

/** The CDI is about banking days in Brazil, whatever the server's time zone. */
export function todayInBrazil(now: Date = new Date()): string {
  // The Swedish format happens to be ISO's.
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(now);
}

/** Holidays on a fixed date, "MM-DD". */
const FIXED_HOLIDAYS = new Set([
  "01-01",
  "04-21",
  "05-01",
  "09-07",
  "10-12",
  "11-02",
  "11-15",
  "12-25",
]);

/** Carnival Monday and Tuesday, Good Friday and Corpus Christi, in days from Easter. */
const EASTER_HOLIDAYS = [-48, -47, -2, 60];

/** Gregorian Easter Sunday (the "anonymous" algorithm). */
function easter(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return isoDate(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * Whether the CDI is published for this date. The published rates are what
 * counts, this only answers for days they don't cover yet: which ones to ask
 * for, and which ones to estimate.
 */
export function isBusinessDay(date: string): boolean {
  const weekday = new Date(date).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  const year = Number(date.slice(0, 4));
  const monthDay = date.slice(5);
  if (FIXED_HOLIDAYS.has(monthDay)) return false;
  // A national holiday only since 2024 (Lei 14.759/2023).
  if (monthDay === "11-20" && year >= 2024) return false;
  return !EASTER_HOLIDAYS.includes(daysBetween(easter(year), date));
}

/** The last `count` months until today's, oldest first. `next` is the first day of the one after. */
export function lastMonths(
  today: string,
  count: number,
): { month: string; next: string }[] {
  const [year, month] = today.split("-").map(Number) as [number, number];
  const firstDay = (offset: number) =>
    isoDate(new Date(Date.UTC(year, month - 1 + offset, 1)));
  return Array.from({ length: count }, (_, i) => {
    const offset = i - count + 1;
    return {
      month: firstDay(offset).slice(0, 7),
      next: firstDay(offset + 1),
    };
  });
}

/** Every business day from `from` up to but not including `until`. */
export function businessDays(from: string, until: string): string[] {
  const days: string[] = [];
  for (let date = from; date < until; date = addDays(date, 1)) {
    if (isBusinessDay(date)) days.push(date);
  }
  return days;
}

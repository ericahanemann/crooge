import { parseLocalDate, toIntlLocale } from "@/lib/format";

/** "Jan 28", for a date that's at most a year away. */
export function shortDate(date: string, locale: string): string {
  return parseLocalDate(date).toLocaleDateString(toIntlLocale(locale), {
    day: "numeric",
    month: "short",
  });
}

/** "January", or "Jan", of a "YYYY-MM". */
export function monthName(
  month: string,
  locale: string,
  style: "long" | "short" = "long",
): string {
  return parseLocalDate(`${month}-01`).toLocaleDateString(
    toIntlLocale(locale),
    { month: style },
  );
}

/** The "YYYY-MM" before another. */
export function previousMonth(month: string): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return number === 1
    ? `${year - 1}-12`
    : `${year}-${String(number - 1).padStart(2, "0")}`;
}

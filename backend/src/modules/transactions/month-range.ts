/** Parses a "YYYY-MM" key into a `[start, end)` UTC date range covering that month. */
export function monthRange(month: string): { start: Date; end: Date } {
  const [year, mon] = month.split("-").map(Number) as [number, number];
  const start = new Date(Date.UTC(year, mon - 1, 1));
  const end = new Date(Date.UTC(year, mon, 1));
  return { start, end };
}

/** The months of a `[start, end)` range that begins and ends on the first of a month. */
export function monthsInRange(
  start: Date,
  end: Date,
): { start: Date; end: Date }[] {
  const months: { start: Date; end: Date }[] = [];
  for (let from = start; from < end; ) {
    const next = new Date(
      Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1),
    );
    months.push({ start: from, end: next });
    from = next;
  }
  return months;
}

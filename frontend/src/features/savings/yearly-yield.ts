/** The market's year, which the CDI's yearly rate is worked out for. */
const BUSINESS_DAYS = 252;

/**
 * What an envelope yields in a year, in %, before taxes. The percentage of the
 * CDI applies to each day's rate, so it isn't simply a share of the yearly one:
 * 110% of a CDI at 13.65% is 15.11% a year, not 15.02%.
 */
export function yearlyYield(cdiPercent: number, cdiYearly: number): number {
  const daily = (1 + cdiYearly / 100) ** (1 / BUSINESS_DAYS) - 1;
  return ((1 + (daily * cdiPercent) / 100) ** BUSINESS_DAYS - 1) * 100;
}

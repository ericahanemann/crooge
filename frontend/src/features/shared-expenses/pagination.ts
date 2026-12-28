/** The most the backend returns in one page. */
export const MAX_PAGE_SIZE = 100;

/** Paid shares pile up forever, so they start short and grow with "load more" (`?paid=`). */
export const PAID_PAGE_STEP = 20;

/** Reads `?paid=`, falling back to the first step for anything invalid. */
export function parsePaidPageSize(param: string | undefined): number {
  const value = Number(param);
  return Number.isInteger(value) &&
    value >= PAID_PAGE_STEP &&
    value <= MAX_PAGE_SIZE
    ? value
    : PAID_PAGE_STEP;
}

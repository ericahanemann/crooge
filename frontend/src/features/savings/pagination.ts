/** The most the backend returns at once. */
export const MAX_ENTRIES = 500;

/** The history starts short and grows with "load more" (`?entries=`). */
export const ENTRIES_STEP = 20;

/** Reads `?entries=`, falling back to the first step for anything invalid. */
export function parseEntriesPageSize(param: string | undefined): number {
  const value = Number(param);
  return Number.isInteger(value) &&
    value >= ENTRIES_STEP &&
    value <= MAX_ENTRIES
    ? value
    : ENTRIES_STEP;
}

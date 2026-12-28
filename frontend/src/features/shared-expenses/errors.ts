/**
 * The backend's `code`s for a broken rule about shares, plus two of our own
 * for a share that isn't there and for everything else. Each has a message
 * under `sharedExpenses.errors`. Not in `actions.ts`: a "use server" file
 * can only export async functions.
 */
export const SHARE_ERROR_CODES = [
  "share_not_open",
  "share_not_paid",
  "share_amount_changed",
  "not_friends",
  "currency_mismatch",
  "shares_exceed_amount",
  "category_not_found",
  "expense_already_added",
] as const;

export type ShareErrorCode =
  (typeof SHARE_ERROR_CODES)[number] | "not_found" | "unknown";

/** For `attempt`: the request itself didn't go through. */
export const FAILED_REQUEST = { ok: false as const, code: "unknown" as const };

/**
 * Whether the page has something new to show after an action. Also true for
 * a refused one: it usually means the other person has just changed
 * something. Not for a request that didn't go through, since refreshing
 * without a connection makes Next leave for the browser's offline page.
 */
export function needsRefresh(
  result: { ok: true } | { ok: false; code: ShareErrorCode },
): boolean {
  return result.ok || result.code !== "unknown";
}

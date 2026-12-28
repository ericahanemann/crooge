/**
 * The backend's `code`s for a broken rule about envelopes, plus two of our
 * own for something that isn't there and for everything else. Each has a
 * message under `savings.errors`. Not in `actions.ts`: a "use server" file
 * can only export async functions.
 */
export const ENVELOPE_ERROR_CODES = [
  "insufficient_funds",
  "envelope_archived",
  "envelope_not_empty",
  "entry_not_editable",
  "envelope_too_large",
  "cdi_unavailable",
  "cdi_requires_brl",
  "emptied_later",
  "envelope_shared",
  "not_manager",
  "too_many_people",
  "not_friends",
  "currency_mismatch",
] as const;

export type EnvelopeErrorCode =
  (typeof ENVELOPE_ERROR_CODES)[number] | "not_found" | "unknown";

/** For `attempt`: the request itself didn't go through. */
export const FAILED_REQUEST = { ok: false as const, code: "unknown" as const };

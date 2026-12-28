"use server";

import type { EnvelopeGoal } from "@/lib/types";
import { backendFetch } from "@/server/backend-fetch";
import { ENVELOPE_ERROR_CODES, type EnvelopeErrorCode } from "./errors";

export type EnvelopeActionResult =
  { ok: true } | { ok: false; code: EnvelopeErrorCode };

async function envelopeRequest(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<EnvelopeActionResult> {
  const response = await backendFetch(`/envelopes${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  if (response.ok) return { ok: true };

  const error = await response.json().catch(() => null);
  const code = ENVELOPE_ERROR_CODES.find((known) => known === error?.code);
  if (code) return { ok: false, code };
  return { ok: false, code: response.status === 404 ? "not_found" : "unknown" };
}

/** `starting` is what was already saved: it doesn't touch any month. */
export async function createEnvelopeAction(input: {
  name: string;
  starting?: { amount: number; date: string };
  goal?: EnvelopeGoal;
}): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", "", input);
}

/** `goal` replaces the whole goal, and null removes it. */
export async function updateEnvelopeAction(
  id: string,
  input: { name?: string; goal?: EnvelopeGoal | null; archived?: boolean },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("PATCH", `/${id}`, input);
}

export async function deleteEnvelopeAction(
  id: string,
): Promise<EnvelopeActionResult> {
  return envelopeRequest("DELETE", `/${id}`);
}

export async function depositAction(
  id: string,
  movement: { amount: number; date: string },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", `/${id}/entries`, {
    kind: "deposit",
    ...movement,
  });
}

/** `amount` is what the user received, also with `everything`, which leaves the envelope empty whatever the amount. */
export async function withdrawAction(
  id: string,
  movement: { amount: number; date: string; everything: boolean },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", `/${id}/entries`, {
    kind: "withdrawal",
    ...movement,
  });
}

/** Corrects how much there is. `date` is the user's today. */
export async function setValueAction(
  id: string,
  input: { value: number; date: string },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", `/${id}/value`, input);
}

export async function updateEntryAction(
  id: string,
  entryId: string,
  input: { amount: number; date: string },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("PATCH", `/${id}/entries/${entryId}`, input);
}

export async function deleteEntryAction(
  id: string,
  entryId: string,
): Promise<EnvelopeActionResult> {
  return envelopeRequest("DELETE", `/${id}/entries/${entryId}`);
}

"use server";

import type { EnvelopeGoal, EnvelopeYield, NewEnvelopePart } from "@/lib/types";
import { backendFetch } from "@/server/backend-fetch";
import { ENVELOPE_ERROR_CODES, type EnvelopeErrorCode } from "./errors";

export type EnvelopeActionResult =
  { ok: true } | { ok: false; code: EnvelopeErrorCode };

async function send(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<Response> {
  return backendFetch(path, {
    method,
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
}

async function toResult(response: Response): Promise<EnvelopeActionResult> {
  if (response.ok) return { ok: true };
  const error = await response.json().catch(() => null);
  const code = ENVELOPE_ERROR_CODES.find((known) => known === error?.code);
  if (code) return { ok: false, code };
  return { ok: false, code: response.status === 404 ? "not_found" : "unknown" };
}

async function envelopeRequest(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<EnvelopeActionResult> {
  return toResult(await send(method, `/envelopes${path}`, body));
}

export async function createEnvelopeAction(
  input: NewEnvelopePart & {
    name: string;
    goal?: EnvelopeGoal;
    emergency?: boolean;
  },
): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", "", input);
}

/** `goal` replaces the whole goal, and null removes it. `yield` applies from today on, and null stops it. `emergency` takes that mark off any other envelope. */
export async function updateEnvelopeAction(
  id: string,
  input: {
    name?: string;
    goal?: EnvelopeGoal | null;
    yield?: EnvelopeYield | null;
    availableFrom?: string | null;
    archived?: boolean;
    emergency?: boolean;
  },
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

/** Shares the envelope, or adds people to one that already is. They're in once they accept. */
export async function inviteFriendsAction(
  id: string,
  friendIds: string[],
): Promise<EnvelopeActionResult> {
  return envelopeRequest("POST", `/${id}/invites`, { friendIds });
}

/** Removes someone from a shared envelope. With the user's own id, they leave it. */
export async function removeMemberAction(
  id: string,
  userId: string,
): Promise<EnvelopeActionResult> {
  return envelopeRequest("DELETE", `/${id}/members/${userId}`);
}

/** Joins a shared envelope. Gives back the id of the user's own part. */
export async function acceptInviteAction(
  inviteId: string,
  part: NewEnvelopePart,
): Promise<
  { ok: true; envelopeId: string } | { ok: false; code: EnvelopeErrorCode }
> {
  const response = await send(
    "POST",
    `/envelope-invites/${inviteId}/accept`,
    part,
  );
  if (response.ok) {
    const { envelopeId } = await response.json();
    return { ok: true, envelopeId };
  }
  const result = await toResult(response);
  return result.ok ? { ok: false, code: "unknown" } : result;
}

/** Declines an invitation, or cancels one the user sent. */
export async function dropInviteAction(
  inviteId: string,
): Promise<EnvelopeActionResult> {
  return toResult(await send("DELETE", `/envelope-invites/${inviteId}`));
}

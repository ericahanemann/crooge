"use server";

import type { Friendship } from "@/lib/types";
import { backendFetch } from "@/server/backend-fetch";

type SendRequestResult =
  | { ok: true; friendship: Friendship }
  | {
      ok: false;
      code:
        | "not_found"
        | "self"
        | "already_friends"
        | "already_sent"
        | "pending_incoming"
        | "unknown";
      message: string;
    };

export async function sendFriendRequestAction(
  email: string,
): Promise<SendRequestResult> {
  const response = await backendFetch("/friendships", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    let code: SendRequestResult & { ok: false } extends { code: infer C }
      ? C
      : never = "unknown";
    if (response.status === 404) code = "not_found";
    else if (response.status === 400) code = "self";
    else if (response.status === 409) code = body?.code ?? "unknown";
    return { ok: false, code, message: body?.message ?? "request failed" };
  }

  return { ok: true, friendship: await response.json() };
}

/** Accepted friends, for the expense dialogs, or `null` if they couldn't be loaded. A read, but as an action so client components can call it (same as `listCategoriesAction`). */
export async function listFriendsAction(): Promise<Friendship[] | null> {
  const response = await backendFetch("/friendships");
  if (!response.ok) return null;
  const friendships: Friendship[] = await response.json();
  return friendships.filter((f) => f.status === "accepted");
}

export async function acceptFriendRequestAction(
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const response = await backendFetch(`/friendships/${id}/accept`, {
    method: "PATCH",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    return { ok: false, message: body?.message ?? "request failed" };
  }

  return { ok: true };
}

export async function deleteFriendshipAction(
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const response = await backendFetch(`/friendships/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    return { ok: false, message: body?.message ?? "request failed" };
  }

  return { ok: true };
}

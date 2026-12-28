"use server";

import { backendFetch } from "@/server/backend-fetch";
import { SHARE_ERROR_CODES, type ShareErrorCode } from "./errors";

export type ShareActionResult =
  { ok: true } | { ok: false; code: ShareErrorCode };

/** Every action on a share answers 204, or an error whose `code` says which rule it broke. */
async function shareRequest(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<ShareActionResult> {
  const response = await backendFetch(`/shared-expenses/${path}`, {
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
  const code = SHARE_ERROR_CODES.find((known) => known === error?.code);
  if (code) return { ok: false, code };
  return { ok: false, code: response.status === 404 ? "not_found" : "unknown" };
}

/** `amount` is the one the user saw: the backend refuses the payment if the owner has changed it since. */
export async function payShareAction(
  id: string,
  payment: { amount: number; date: string; category: string },
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/pay`, payment);
}

export async function receiveShareAction(
  id: string,
  payment: { amount: number; date: string },
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/receive`, payment);
}

export async function undoPaymentAction(
  id: string,
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/undo`);
}

export async function declineShareAction(
  id: string,
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/decline`);
}

export async function resendShareAction(
  id: string,
  amount: number,
): Promise<ShareActionResult> {
  return shareRequest("PATCH", id, { amount });
}

export async function dropShareAction(id: string): Promise<ShareActionResult> {
  return shareRequest("DELETE", id);
}

/** For a share its owner marked as received: adds the matching expense to the user's own account. */
export async function addShareExpenseAction(
  id: string,
  payment: { date: string; category: string },
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/expense`, payment);
}

export async function removeShareExpenseAction(
  id: string,
): Promise<ShareActionResult> {
  return shareRequest("DELETE", `${id}/expense`);
}

export async function dismissShareExpenseAction(
  id: string,
): Promise<ShareActionResult> {
  return shareRequest("POST", `${id}/dismiss-expense`);
}

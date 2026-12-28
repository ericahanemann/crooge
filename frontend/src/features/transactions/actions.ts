"use server";

import type {
  CreditCardSummary,
  ShareInput,
  TransactionPaymentMethod,
} from "@/lib/types";
import { backendFetch, backendFetchJson } from "@/server/backend-fetch";

export interface CreateTransactionInput {
  type: "income" | "expense";
  description: string;
  amount: number;
  date: string;
  category: string;
  paymentMethod?: "debit_pix" | "credit";
  creditCardId?: string;
  timing?: "one_time" | "installments" | "recurring";
  installments?: number;
  frequency?: "monthly" | "annual";
  /** What friends owe for this expense. For installments, of the whole purchase. */
  shares?: ShareInput[];
}

/** The `code`s the backend can answer with that have a message of their own. */
const BACKEND_ERROR_CODES = [
  "credit_limit_exceeded",
  "not_friends",
  "currency_mismatch",
  "shares_exceed_amount",
  "share_not_open",
] as const;

export type TransactionErrorCode =
  (typeof BACKEND_ERROR_CODES)[number] | "no_credit_card" | "unknown";

type ActionResult =
  { ok: true } | { ok: false; code: TransactionErrorCode; message: string };

async function toFailure(response: Response): Promise<ActionResult> {
  const body = await response.json().catch(() => null);
  return {
    ok: false,
    code: BACKEND_ERROR_CODES.find((code) => code === body?.code) ?? "unknown",
    message: body?.message ?? "request failed",
  };
}

/**
 * `input.creditCardId` is only needed if the caller already knows which
 * card to use (e.g. the credit-card pages, which always have one in
 * context). Callers without a card picker (the Monthly page's expense
 * dialog) can omit it when `paymentMethod` is `"credit"` — this resolves
 * to the user's first card server-side, since there's no multi-card UI yet.
 */
export async function createTransactionAction(
  input: CreateTransactionInput,
): Promise<ActionResult> {
  let creditCardId = input.creditCardId;

  if (input.paymentMethod === "credit" && !creditCardId) {
    const cards = await backendFetchJson<CreditCardSummary[]>("/credit-cards");
    const [firstCard] = cards;
    if (!firstCard) {
      return { ok: false, code: "no_credit_card", message: "no credit card" };
    }
    creditCardId = firstCard.id;
  }

  const response = await backendFetch("/transactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, creditCardId }),
  });

  if (!response.ok) return toFailure(response);

  return { ok: true };
}

export interface UpdateTransactionInput {
  description?: string;
  amount?: number;
  date?: string;
  category?: string;
  paymentMethod?: TransactionPaymentMethod;
  creditCardId?: string;
  /** The wanted set of unpaid shares. For an installment, of this one, applied to the later ones too. Omit to leave them alone. */
  shares?: ShareInput[];
}

/**
 * `input.paymentMethod === "credit"` with no `input.creditCardId` resolves
 * to the caller's first card server-side — same "no multi-card UI yet"
 * fallback `createTransactionAction` uses, so switching a transaction onto
 * a card from a context with no card picker (the Monthly page) still works.
 */
export async function updateTransactionAction(
  id: string,
  input: UpdateTransactionInput,
): Promise<ActionResult> {
  let creditCardId = input.creditCardId;

  if (input.paymentMethod === "credit" && !creditCardId) {
    const cards = await backendFetchJson<CreditCardSummary[]>("/credit-cards");
    const [firstCard] = cards;
    if (!firstCard) {
      return { ok: false, code: "no_credit_card", message: "no credit card" };
    }
    creditCardId = firstCard.id;
  }

  const response = await backendFetch(`/transactions/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, creditCardId }),
  });

  if (!response.ok) return toFailure(response);

  return { ok: true };
}

export async function deleteTransactionAction(
  id: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const response = await backendFetch(`/transactions/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    return { ok: false, message: body?.message ?? "request failed" };
  }

  return { ok: true };
}

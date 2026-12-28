import type { Transaction } from "../../generated/prisma/client.ts";
import {
  type ExpenseShareRow,
  serializeExpenseShare,
} from "../shared-expenses/serialize.ts";

const TIMING_TO_API = {
  ONE_TIME: "oneTime",
  INSTALLMENT: "installment",
  RECURRING: "recurring",
} as const;

const PAYMENT_METHOD_TO_API = {
  DEBIT_PIX: "debit_pix",
  CREDIT: "credit",
} as const;

function readOnlyReason(row: Transaction) {
  if (row.creditCardBillId) return "credit_card_bill" as const;
  if (row.settledShareId) return "shared_expense" as const;
  if (row.envelopeEntryId) return "envelope" as const;
  return undefined;
}

/** API responses mirror the frontend's `Transaction` shape (`frontend/src/lib/types.ts`): a single signed `amount`, no separate `type` field. */
export function serializeTransaction(
  row: Transaction & { shares?: ExpenseShareRow[] },
) {
  const reason = readOnlyReason(row);
  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    category: row.category,
    description: row.description,
    amount: row.type === "EXPENSE" ? -Number(row.amount) : Number(row.amount),
    timing: TIMING_TO_API[row.timing],
    installmentCurrent: row.installmentCurrent ?? undefined,
    installmentTotal: row.installmentTotal ?? undefined,
    paymentMethod: row.paymentMethod
      ? PAYMENT_METHOD_TO_API[row.paymentMethod]
      : undefined,
    creditCardId: row.creditCardId ?? undefined,
    readOnly: reason !== undefined,
    readOnlyReason: reason,
    shares: row.shares?.length
      ? row.shares.map(serializeExpenseShare)
      : undefined,
  };
}

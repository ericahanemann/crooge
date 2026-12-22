// shared shapes returned by lib/data.ts, sourced from the real backend API.

/** Every category, seeded or user-created, is a real per-user row — see `Category` below. This is just that row's id. */
export type CategoryId = string;
export type TransactionTiming = "oneTime" | "installment" | "recurring";

export type TransactionPaymentMethod = "debit_pix" | "credit";

export interface Transaction {
  id: string;
  date: string;
  category: CategoryId;
  description: string;
  amount: number;
  timing: TransactionTiming;
  installmentCurrent?: number;
  installmentTotal?: number;
  /** Expense only — absent for income. */
  paymentMethod?: TransactionPaymentMethod;
  /** Only present when paymentMethod is "credit". */
  creditCardId?: string;
  /** True for a row materialized from a credit card bill — read-only, can't be edited/deleted. */
  readOnly: boolean;
}

export type CreditCardBrand = "visa" | "mastercard" | "amex" | "elo";

export interface CreditCardSummary {
  id: string;
  name: string;
  brand: CreditCardBrand;
  limit: number;
  closingDay: number;
  dueDay: number;
  available: number;
  currentMonth: string;
}

export type CreditCardBillStatus = "paid" | "overdue" | "current" | "future";

export interface CreditCardBill {
  month: string;
  amount: number;
  status: CreditCardBillStatus;
  closingDate: string;
  dueDate: string;
}

export interface CreditCardBillsPage {
  items: CreditCardBill[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TransactionsPage {
  items: Transaction[];
  total: number;
  page: number;
  pageSize: number;
  /** Every category used by a transaction this month, ignoring the current search/category filter — for the filter dropdown. */
  categories: CategoryId[];
}

/** One card's entry in `GET /credit-cards/due-bills`: the bill due in the requested month and the unpaid total due after it. */
export interface CreditCardDueBill {
  card: Pick<CreditCardSummary, "id" | "name" | "brand">;
  /** Null when no bill is due that month. */
  bill: CreditCardBill | null;
  /** Unpaid bills due after the requested month (not after today). */
  upcomingTotal: number;
}

export interface CreditCardDetail extends CreditCardSummary {
  bills: CreditCardBill[];
}

export type CategoryKind = "expense" | "income";

export interface Category {
  id: string;
  kind: CategoryKind;
  label: string;
  icon: string;
  isFallback: boolean;
  isSystem: boolean;
}

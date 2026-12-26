// hand-written mirror of the backend's response and input shapes, shared by
// every feature's `queries.ts` and `actions.ts`. Keep it in step with the
// backend in the same change (see the repo-wide AGENTS.md).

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

// ---- account and session (auth endpoints) ----

export type Locale = "en" | "pt-BR";

export type Theme = "light" | "dark";

export type ColorTheme = "pink" | "violet" | "emerald" | "amber" | "sky";

export type Currency = "BRL" | "USD" | "EUR";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  locale: Locale;
  theme: Theme;
  colorTheme: ColorTheme;
  currency: Currency;
  savingsRate: number;
  /** Google's own picture URL, set automatically on Google sign-in/link. Null → `UserAvatar` falls back to initials. There's no way to set this by hand. */
  avatarUrl: string | null;
  /** False for a Google-only account that's never set one — `updatePassword` doesn't need `currentPassword` in that case. */
  hasPassword: boolean;
  hasGoogleAccount: boolean;
  pendingFriendRequests: number;
}

// ---- friendships ----

export type FriendshipStatus = "pending" | "accepted";
export type FriendshipDirection = "sent" | "received";

export interface FriendshipUser {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface Friendship {
  id: string;
  status: FriendshipStatus;
  direction: FriendshipDirection;
  user: FriendshipUser;
  createdAt: string;
}

/** Every field optional — a caller sends only what changed. */
export interface UpdateProfileInput {
  name?: string;
  email?: string;
  currentPassword?: string;
  locale?: Locale;
  theme?: Theme;
  colorTheme?: ColorTheme;
  currency?: Currency;
  savingsRate?: number;
}

export interface SignupCategory {
  kind: "expense" | "income";
  label: string;
  icon: string;
  isFallback?: boolean;
}

export interface Session {
  accessToken: string;
  refreshToken: string;
}

export interface GoogleSession extends Session {
  /** Whether this call created a brand-new account — the frontend needs this to decide which way preference-cookie reconciliation goes, same distinction `signUpAction`/`signInAction` make for password auth. */
  created: boolean;
}

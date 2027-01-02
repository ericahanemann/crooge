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
  /** True for a row the app created by itself (see `readOnlyReason`) — can't be edited/deleted. */
  readOnly: boolean;
  /** Only present when `readOnly`. "shared_expense" is the income or expense from paying a share, removed by undoing that payment. "envelope" is money saved or taken out, changed on the savings page. */
  readOnlyReason?: "credit_card_bill" | "shared_expense" | "envelope";
  /** What each friend owes for this expense. Absent when it isn't shared. */
  shares?: ExpenseShare[];
}

export type ShareStatus = "pending" | "declined" | "paid";

export interface ExpenseShare {
  id: string;
  friend: SharedExpensePerson;
  amount: number;
  status: ShareStatus;
}

/** One entry of the `shares` sent with an expense. */
export interface ShareInput {
  friendId: string;
  amount: number;
}

export interface MonthlySummary {
  /** income − spent − saved + withdrawn. */
  balance: number;
  income: number;
  spent: number;
  /** Put into envelopes. Not part of `spent`. */
  saved: number;
  /** Taken out of envelopes. Not part of `income`. */
  withdrawn: number;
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
  /** Shares waiting for the user: due ones they owe, received ones whose expense they can still add, and their own that were declined. */
  pendingSharedExpenses: number;
  /** Invitations to save together in an envelope. */
  pendingEnvelopeInvites: number;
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
  /** Expenses and envelopes can only be shared between people using the same currency. */
  sameCurrency: boolean;
  /** Names of the envelopes the two save in together. */
  sharedEnvelopes: string[];
  createdAt: string;
}

// ---- shared expenses ----

export type SharedExpensePerson = Pick<
  FriendshipUser,
  "id" | "name" | "avatarUrl"
>;

/** A share from the user's side: `user` is always the other person. */
export interface SharedExpense {
  id: string;
  user: SharedExpensePerson;
  description: string;
  /** The date of the expense. */
  date: string;
  /** The whole expense (for an installment, that installment). */
  totalAmount: number;
  /** What the friend owes the owner. */
  amount: number;
  status: ShareStatus;
  installmentCurrent?: number;
  installmentTotal?: number;
  /** Only present when paid. */
  paidOn?: string;
  canUndo: boolean;
  /** Only for the friend, on a share the owner marked as received: whether they've added the matching expense. */
  friendExpense?: "suggested" | "added" | "dismissed";
}

export interface SharedExpenseList {
  items: SharedExpense[];
  /** How many there are, which can be more than `items` holds. */
  total: number;
}

/** One direction of the user's shared expenses. */
export interface SharedExpenseSide {
  /** What can be settled now. For the user's debts, also the received shares whose expense they can still add. */
  due: SharedExpenseList;
  upcoming: SharedExpenseList;
  paid: SharedExpenseList;
}

/** What the user and one other person owe each other. */
export interface SharedExpenseBalance {
  user: SharedExpensePerson;
  owedByMe: number;
  owedToMe: number;
  /** Unpaid shares between the two, upcoming ones included. */
  unpaidCount: number;
}

export interface SharedExpensesOverview {
  balances: SharedExpenseBalance[];
  owedByMe: SharedExpenseSide;
  owedToMe: SharedExpenseSide & { declined: SharedExpenseList };
}

// ---- savings ----

export interface EnvelopeTotals {
  /** What's there now, before taxes: deposited − withdrawn − taxed + yielded. */
  total: number;
  /** What would be received by taking everything out now, after estimated taxes. */
  available: number;
  /** Everything ever put in, starting amounts included. */
  deposited: number;
  /** As received by the user. */
  withdrawn: number;
  /** Estimated taxes on what was taken out. */
  taxed: number;
  /** Negative if the money lost value. */
  yielded: number;
}

export interface EnvelopeGoal {
  amount: number;
  date?: string;
}

/** `cdb` also covers RDBs and the banks' own savings boxes. */
export type EnvelopeInvestment = "cdb" | "lci_lca";

export interface EnvelopeYield {
  cdiPercent: number;
  investment: EnvelopeInvestment;
}

export interface Envelope extends EnvelopeTotals {
  id: string;
  name: string;
  goal?: EnvelopeGoal;
  /** Only while it follows the CDI. `annualPercent` is the CDI now, missing when some rates couldn't be loaded: the amounts then lack part of the yield. */
  yield?: EnvelopeYield & { annualPercent?: number };
  /** When the bank allows a withdrawal. Only a reminder. */
  availableFrom?: string;
  /** Always empty, and closed to changes until reopened. */
  archived: boolean;
  /** Whether it's the one the user keeps for emergencies. At most one is. */
  emergency: boolean;
  /** Only while it's shared. Everything outside it is about the user's own part, except the name and goal, which are everyone's. */
  shared?: SharedEnvelope;
}

export interface EnvelopeMember {
  user: SharedExpensePerson;
  isMe: boolean;
  isManager: boolean;
  /** Before taxes. */
  total: number;
}

export interface SharedEnvelope {
  /** Whether the user can change the name and goal, invite and remove people. */
  isManager: boolean;
  /** Everyone's parts together, before and after taxes. */
  total: number;
  available: number;
  /** In the order they joined, the user included. */
  members: EnvelopeMember[];
  /** People who haven't answered yet. */
  invites: { id: string; user: SharedExpensePerson }[];
}

/** An invitation the user hasn't answered. */
export interface EnvelopeInvite {
  id: string;
  /** The envelope's. */
  name: string;
  invitedBy: SharedExpensePerson;
}

/** What someone starts with, in an envelope of their own or in their part of a shared one. */
export interface NewEnvelopePart {
  /** What was already saved: it doesn't touch any month. */
  starting?: { amount: number; date: string };
  yield?: EnvelopeYield;
  availableFrom?: string;
}

export interface EnvelopesOverview extends EnvelopeTotals {
  envelopes: Envelope[];
  /** The total at the end of each of the last 12 months, oldest first. The last one is the current month, so far. */
  months: { month: string; total: number }[];
  /** 6 months of what the user usually spends. Only without an emergency envelope, and with enough history. */
  suggestedEmergencyGoal?: number;
}

export type EnvelopeEntryKind =
  | "starting"
  | "deposit"
  | "withdrawal"
  | "adjustment"
  /** These two are worked out by the backend, one per month and one per taxed withdrawal: they can't be changed. */
  | "yield"
  | "tax"
  /** About someone else in a shared envelope, with no amount. */
  | "joined"
  | "left";

export interface EnvelopeEntry {
  id: string;
  kind: EnvelopeEntryKind;
  /** Signed: what it does to the envelope's total. */
  amount: number;
  date: string;
  /** Whose it is, when it isn't the user's: it can't be changed then. Null if they've deleted their account. */
  person?: SharedExpensePerson | null;
}

export interface EnvelopeDetail extends Envelope {
  /** Newest first. `total` can be more than `items` holds. */
  entries: { items: EnvelopeEntry[]; total: number };
  /** Every deposit still there, in the order they leave: what would be received for it today, and the tax on top. */
  withdrawable: { net: number; tax: number }[];
  /** The name of the user's emergency envelope, when it's another one. */
  otherEmergency?: string;
}

/** What the next months already have to pay for (`GET /dashboard/commitments`). */
export interface Commitments {
  /** Whether the user ever recorded an expense. */
  hasExpenses: boolean;
  /** The current month and the 5 after it. */
  months: MonthCommitments[];
  /** Only with enough history to know it. */
  typicalIncome?: number;
  /** The next time something bought in installments is paid off. `month` is the first one without it. */
  release?: { month: string; amount: number; descriptions: string[] };
}

export interface MonthCommitments {
  /** "YYYY-MM" */
  month: string;
  total: number;
  /** Not counting what's charged to a card, which is part of `cardBills`. Same for `installments`. */
  recurring: number;
  cardBills: number;
  installments: number;
}

/** What the dashboard's cards show (`GET /dashboard/insights`). A card whose part is missing or empty isn't there. */
export interface Insights {
  emergencyFund?: {
    /** After taxes, and only the user's part. */
    available: number;
    goal?: number;
    /** Only with enough history to know it. */
    typicalSpending?: number;
  };
  bestCard?: {
    /** The longest time to pay first. A single one means waiting for its bill to close is better. */
    cards: { id: string; name: string; dueDate: string; daysToPay: number }[];
    /** From that day, this card gives the longest time. */
    next: { name: string; from: string; daysToPay: number };
  };
  /** This month so far, next to what's usual by this day. */
  offUsual: { category: string; amount: number; usual: number }[];
  /** The most expensive first. */
  recurring: {
    id: string;
    description: string;
    yearlyCost: number;
    /** Only for what's charged once a year. */
    nextDate?: string;
  }[];
  monthYield?: {
    amount: number;
    /** Recurring expenses it pays for. */
    covers: string[];
  };
  smallPurchases?: {
    count: number;
    total: number;
    /** Each one cost less than this. */
    limit: number;
    usual: number;
  };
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

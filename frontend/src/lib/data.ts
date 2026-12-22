import { cache } from "react";
import { ApiError, type AuthUser, getMe } from "./auth-api";
import {
  BackendError,
  backendFetchJson,
  redirectToSignin,
} from "./backend-fetch";
import { getAccessToken } from "./session";
import type {
  Category,
  CategoryKind,
  CreditCardBill,
  CreditCardBillsPage,
  CreditCardDetail,
  CreditCardDueBill,
  CreditCardSummary,
  Transaction,
  TransactionsPage,
} from "./types";

/**
 * `GET /credit-cards/:id/bills` is paginated server-side (max page size 60 —
 * 5 years of monthly cycles). The bills-summary chart wants the whole
 * history in one shot, so this always asks for the max page rather than the
 * smaller default (the current-bill page narrows it with `from` instead).
 * Known limit: a card older than 5 years would need real "load more"
 * pagination here, which nothing in the UI does yet.
 */
const MAX_BILLS_PAGE_SIZE = 60;

// Data-fetching seam for the whole app: every server component that needs
// account/transaction/card data calls through here instead of calling the
// backend directly. Each function does whatever number of backend calls it
// takes to produce the shape components expect — callers don't need to know
// the backend splits card detail/bills across separate endpoints.

/**
 * The signed-in user, or `null` when there's no session or the backend
 * rejects the token. Never redirects, unlike every other read here: the
 * locale layout calls it for *every* page, sign-in included, to seed
 * `AuthProvider` (see `app/[locale]/layout.tsx`), and a redirect from the
 * sign-in page's own render would loop.
 */
export const getSessionUser = cache(async (): Promise<AuthUser | null> => {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    return await getMe(token);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/**
 * The signed-in user's profile/preferences — mainly fetched here for
 * `currency` (display formatting, never a data fetch concern of its own
 * elsewhere). Built on `getSessionUser`, and `cache()`d, so the locale
 * layout and every `<Suspense>`-streamed section on the page (see
 * `monthly/page.tsx`, `current-bill/page.tsx`) share one `/me` request per
 * render pass. Redirects to `/signin` like any other authenticated read.
 */
export const getProfile = cache(async (): Promise<AuthUser> => {
  const user = await getSessionUser();
  return user ?? redirectToSignin();
});

export async function getMonthlySummary(month: string) {
  return backendFetchJson<{ balance: number; income: number; spent: number }>(
    `/transactions/summary?month=${month}`,
  );
}

export async function getMonthlyTransactions(
  month: string,
  options: {
    page?: number;
    pageSize?: number;
    search?: string;
    category?: string;
  } = {},
): Promise<TransactionsPage> {
  const params = new URLSearchParams({ month });
  if (options.page) params.set("page", String(options.page));
  if (options.pageSize) params.set("pageSize", String(options.pageSize));
  if (options.search) params.set("search", options.search);
  if (options.category) params.set("category", options.category);
  return backendFetchJson<TransactionsPage>(`/transactions?${params}`);
}

/**
 * `cache()`d like `getProfile`: the credit card pages read the card list in
 * the page itself (to pick the selected card) and again in a streamed
 * section. Next already de-dupes identical GET `fetch`es within a render, so
 * this isn't about the network — it skips re-parsing the same JSON and keeps
 * the de-dupe explicit instead of depending on fetch memoization.
 */
export const getCreditCards = cache(
  async (): Promise<CreditCardSummary[]> =>
    backendFetchJson<CreditCardSummary[]>("/credit-cards"),
);

/**
 * A card only has a persisted `CreditCardBill` row for cycles a transaction
 * or an early payment has already touched — a brand-new card has none yet.
 * `/credit-cards/:id`'s `currentBill` is always synthesized on the fly even
 * then, so if `/bills` came back without one, splice that synthesized bill
 * in (sorted by month, matching `/bills`' own ordering) rather than leaving
 * every `bills.find((b) => b.status === "current")` caller with nothing.
 */
function withCurrentBill(
  bills: CreditCardBill[],
  currentBill: CreditCardBill,
): CreditCardBill[] {
  if (bills.some((b) => b.status === "current")) return bills;
  const insertAt = bills.findIndex((b) => b.month > currentBill.month);
  const index = insertAt === -1 ? bills.length : insertAt;
  return [...bills.slice(0, index), currentBill, ...bills.slice(index)];
}

/**
 * Returns `null` if the card doesn't exist or doesn't belong to the user.
 *
 * `fromMonth` limits `bills` to that cycle and later. The current-bill page
 * passes the card's `currentMonth`: it only shows the open bill and the
 * future ones, and the full history costs the backend a scan of every
 * transaction in up to 60 cycles. Leave it out for the whole history (the
 * bills-summary chart).
 */
export const getCreditCard = cache(async function getCreditCard(
  cardId: string,
  fromMonth?: string,
): Promise<CreditCardDetail | null> {
  const billsQuery = new URLSearchParams({
    pageSize: String(MAX_BILLS_PAGE_SIZE),
  });
  if (fromMonth) billsQuery.set("from", fromMonth);
  try {
    const [detail, billsPage] = await Promise.all([
      backendFetchJson<CreditCardSummary & { currentBill: CreditCardBill }>(
        `/credit-cards/${cardId}`,
      ),
      backendFetchJson<CreditCardBillsPage>(
        `/credit-cards/${cardId}/bills?${billsQuery}`,
      ),
    ]);
    const { currentBill, ...summary } = detail;

    // backend returns most-recent-first; every consumer here (chart x-axis,
    // `withCurrentBill`'s insertion logic) expects oldest-first.
    const bills = [...billsPage.items].reverse();

    return { ...summary, bills: withCurrentBill(bills, currentBill) };
  } catch (error) {
    if (error instanceof BackendError && error.status === 404) return null;
    throw error;
  }
});

/**
 * For each active card, oldest first: the bill due in `month` and what's
 * unpaid after it. The Monthly page's card tile reads this instead of
 * `getCreditCards` → `getCreditCard`, which fetched every bill the card had
 * (and computed every card's available credit) to show one bill and one sum.
 */
export async function getCreditCardDueBills(
  month: string,
): Promise<CreditCardDueBill[]> {
  return backendFetchJson<CreditCardDueBill[]>(
    `/credit-cards/due-bills?month=${month}`,
  );
}

export async function getCreditCardTransactions(
  cardId: string,
  month: string,
): Promise<Transaction[]> {
  return backendFetchJson<Transaction[]>(
    `/credit-cards/${cardId}/transactions?month=${month}`,
  );
}

export const getCategories = cache(
  async (kind?: CategoryKind): Promise<Category[]> =>
    backendFetchJson<Category[]>(`/categories${kind ? `?kind=${kind}` : ""}`),
);

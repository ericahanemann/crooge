import "server-only";
import type { TransactionsPage } from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";

// Server-side reads for the monthly page. Like every `queries.ts`, they go
// through `backendFetchJson`, which forwards the session cookie as a Bearer
// token and sends the user to sign-in if the backend rejects it.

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

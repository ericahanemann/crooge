import "server-only";
import type {
  SharedExpenseBalance,
  SharedExpenseDirection,
  SharedExpensesPage,
  SharedExpenseView,
} from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";
import { MAX_PAGE_SIZE } from "./pagination";

export async function getSharedExpenses(
  direction: SharedExpenseDirection,
  view: SharedExpenseView,
  pageSize = MAX_PAGE_SIZE,
): Promise<SharedExpensesPage> {
  const params = new URLSearchParams({
    direction,
    view,
    pageSize: String(pageSize),
  });
  return backendFetchJson<SharedExpensesPage>(`/shared-expenses?${params}`);
}

export async function getSharedExpenseBalances(): Promise<
  SharedExpenseBalance[]
> {
  return backendFetchJson<SharedExpenseBalance[]>("/shared-expenses/summary");
}

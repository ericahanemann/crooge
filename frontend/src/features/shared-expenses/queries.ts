import "server-only";
import type { SharedExpensesOverview } from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";

/** Both directions at once. `paidPageSize` is how many paid shares to get on each. */
export async function getSharedExpenses(
  paidPageSize: number,
): Promise<SharedExpensesOverview> {
  return backendFetchJson<SharedExpensesOverview>(
    `/shared-expenses?paidPageSize=${paidPageSize}`,
  );
}

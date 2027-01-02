import "server-only";
import { unstable_rethrow } from "next/navigation";
import { getCategories } from "@/features/categories/queries";
import type { Category, Commitments, Insights } from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";

/**
 * Null instead of an error, so that the page can say what didn't load where
 * it would have been, already in the server's HTML. An error boundary would
 * only get to it after the JavaScript runs.
 */
async function orNull<T>(request: Promise<T>): Promise<T | null> {
  try {
    return await request;
  } catch (error) {
    // The redirect to sign-in is also an error.
    unstable_rethrow(error);
    console.error("the dashboard couldn't load:", error);
    return null;
  }
}

/** What the next months already have to pay for. */
export function getCommitments(): Promise<Commitments | null> {
  return orNull(backendFetchJson<Commitments>("/dashboard/commitments"));
}

export interface InsightsData extends Insights {
  /** The insights only have the ids. */
  categories: Category[];
}

/** Everything else on the dashboard. */
export function getInsights(): Promise<InsightsData | null> {
  return orNull(
    Promise.all([
      backendFetchJson<Insights>("/dashboard/insights"),
      getCategories("expense"),
    ]).then(([insights, categories]) => ({ ...insights, categories })),
  );
}

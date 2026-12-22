import "server-only";
import { cache } from "react";
import type { Category, CategoryKind } from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";

// Server-side reads for categories, through `backendFetchJson` like every
// `queries.ts`.

export const getCategories = cache(
  async (kind?: CategoryKind): Promise<Category[]> =>
    backendFetchJson<Category[]>(`/categories${kind ? `?kind=${kind}` : ""}`),
);

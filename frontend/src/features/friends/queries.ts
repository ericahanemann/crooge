import "server-only";
import type { Friendship } from "@/lib/types";
import { backendFetchJson } from "@/server/backend-fetch";

export async function getFriendships(): Promise<Friendship[]> {
  return backendFetchJson<Friendship[]>("/friendships");
}

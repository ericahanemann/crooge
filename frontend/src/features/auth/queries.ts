import "server-only";
import { cache } from "react";
import { ApiError } from "@/lib/api-error";
import type { AuthUser } from "@/lib/types";
import { redirectToSignin } from "@/server/backend-fetch";
import { getAccessToken } from "@/server/session";
import { getMe } from "./api";

// Server-side reads of the signed-in account. The locale layout, the
// profile page and any section that formats money (it needs the user's
// currency) call these. Both are `cache()`d, so one render makes one `/me`
// request however many sections ask.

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

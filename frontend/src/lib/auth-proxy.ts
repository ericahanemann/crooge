import { type NextRequest, NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { ApiError, getMe, refreshSession, type Session } from "./auth-api";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_COOKIE_OPTIONS,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE_OPTIONS,
} from "./session";

type AppLocale = (typeof routing.locales)[number];
type CanonicalPath = keyof typeof routing.pathnames;

const GUEST_PATHS: CanonicalPath[] = ["/signin", "/signup"];

function localizedPath(path: CanonicalPath, locale: AppLocale): string {
  const entry = routing.pathnames[path];
  const slug = typeof entry === "string" ? entry : entry[locale];
  return slug === "/" ? `/${locale}` : `/${locale}${slug}`;
}

/**
 * Refresh tokens are single-use, and presenting one twice revokes the whole
 * session family (see the backend's `refresh-session.ts`). A cold page load
 * can fire more than one request through the proxy before the browser has
 * the rotated cookie, so concurrent refreshes of the same token share one
 * backend call. Best-effort: it only de-dupes within one server process.
 */
const inflightRefreshes = new Map<string, Promise<Session>>();

function refreshOnce(refreshToken: string): Promise<Session> {
  let pending = inflightRefreshes.get(refreshToken);
  if (!pending) {
    pending = refreshSession(refreshToken).finally(() => {
      // Keep the settled result around briefly so a request that arrives
      // just after the rotation (still carrying the old cookie) reuses it
      // instead of replaying a now-revoked token.
      setTimeout(() => inflightRefreshes.delete(refreshToken), 10_000);
    });
    inflightRefreshes.set(refreshToken, pending);
  }
  return pending;
}

function setSession(response: NextResponse, session: Session) {
  response.cookies.set(
    ACCESS_TOKEN_COOKIE,
    session.accessToken,
    ACCESS_TOKEN_COOKIE_OPTIONS,
  );
  response.cookies.set(
    REFRESH_TOKEN_COOKIE,
    session.refreshToken,
    REFRESH_TOKEN_COOKIE_OPTIONS,
  );
}

function clearSession(response: NextResponse) {
  response.cookies.delete(ACCESS_TOKEN_COOKIE);
  response.cookies.delete(REFRESH_TOKEN_COOKIE);
}

/** A redirect that still carries whatever session cookies were set or cleared on `from`. */
function redirectWithCookies(
  request: NextRequest,
  pathname: string,
  from: NextResponse,
): NextResponse {
  const redirect = NextResponse.redirect(new URL(pathname, request.url));
  for (const cookie of from.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

/**
 * The server-side auth gate, run by `proxy.ts` after next-intl's routing and
 * before anything renders:
 *
 * - **Expired access token, live refresh token** (a session returning after
 *   15+ minutes away): rotates it here and sets the new cookies on the
 *   response. Next forwards cookies set in the proxy to the same request's
 *   render, so Server Components already see the fresh token instead of
 *   bouncing to `/signin`.
 * - **App page without a session**: redirects to `/signin`.
 * - **Sign-in/sign-up with a session**: checks the token against `/me` and
 *   redirects to the dashboard. Presence alone isn't enough here: a rejected
 *   token would bounce between the two gates forever, so a rejected one is
 *   cleared instead.
 *
 * App pages trust cookie presence (the access cookie's `maxAge` matches the
 * token's lifetime) rather than paying for a `/me` call on every request; a
 * token the backend still rejects falls through to `backendFetch`'s own
 * redirect, and to `AuthGate` on pages that fetch nothing server-side.
 */
export async function applySessionGate(
  request: NextRequest,
  response: NextResponse,
): Promise<NextResponse> {
  // next-intl is still adding the locale prefix; gate the follow-up request.
  if (response.headers.has("location")) return response;

  const [, maybeLocale, ...rest] = request.nextUrl.pathname.split("/");
  const locale = routing.locales.find((l) => l === maybeLocale);
  if (!locale) return response;

  const path = `/${locale}${rest.length ? `/${rest.join("/")}` : ""}`.replace(
    /\/$/,
    "",
  );
  const isGuestPage = GUEST_PATHS.some(
    (p) => localizedPath(p, locale) === path,
  );

  let accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!accessToken && refreshToken) {
    try {
      const session = await refreshOnce(refreshToken);
      setSession(response, session);
      accessToken = session.accessToken;
    } catch {
      clearSession(response);
    }
  }

  if (isGuestPage) {
    if (!accessToken) return response;
    try {
      await getMe(accessToken);
      return redirectWithCookies(request, localizedPath("/", locale), response);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSession(response);
      }
      return response;
    }
  }

  if (!accessToken) {
    return redirectWithCookies(
      request,
      localizedPath("/signin", locale),
      response,
    );
  }
  return response;
}

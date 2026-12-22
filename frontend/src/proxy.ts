import type { NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { applySessionGate } from "@/features/auth/auth-proxy";
import { routing } from "@/i18n/routing";

// next.js renamed `middleware.ts` to `proxy.ts` in this version — this file
// runs on every request (except the excluded paths below): it resolves the
// locale prefix (`/en/...`, `/pt-BR/...`), then applies the session gate
// (refreshing an expired access token, redirecting signed-out visitors away
// from app pages) before the route renders. See `features/auth/auth-proxy.ts`.

const handleI18nRouting = createMiddleware(routing);

export default async function proxy(request: NextRequest) {
  return applySessionGate(request, handleI18nRouting(request));
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};

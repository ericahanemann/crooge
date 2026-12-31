"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { useRouter } from "@/i18n/navigation";
import { useAuth } from "./auth-provider";

/**
 * client-side half of the auth gate. The initial request is already gated
 * on the server (`proxy.ts` → `auth-proxy.ts`) and `AuthProvider` starts
 * with the server's user, so a first render never blocks here. What's left
 * is reacting to the session changing *after* load: "protected" sends the
 * user to /signin once they sign out or a silent refresh fails (used by the
 * (app) layout); "guest" sends them to / once they sign in (used by the
 * (auth) layout). While that redirect is in flight it shows a loading state
 * instead of the page it's leaving.
 */
export function AuthGate({
  children,
  mode,
}: {
  children: React.ReactNode;
  mode: "protected" | "guest";
}) {
  const t = useTranslations("loading");
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (mode === "protected" && status === "unauthenticated") {
      router.replace("/signin");
    }
    if (mode === "guest" && status === "authenticated") {
      router.replace("/");
    }
  }, [mode, status, router]);

  const blocked =
    (mode === "protected" && status === "unauthenticated") ||
    (mode === "guest" && status === "authenticated");

  if (blocked) {
    return (
      <div className="flex flex-col flex-1 items-center justify-center">
        <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
          {t("title")}
        </span>
      </div>
    );
  }

  return <>{children}</>;
}

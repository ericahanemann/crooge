"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useTransition } from "react";

/** In place of what couldn't be loaded, with the rest of the page still there. */
export function LoadError() {
  const t = useTranslations("dashboard");
  const router = useRouter();
  const [retrying, startRetrying] = useTransition();
  return (
    <div className="flex flex-col items-center gap-3.5 py-12 text-center sm:py-24">
      <p
        role="alert"
        className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase"
      >
        {t("loadError")}
      </p>
      <button
        type="button"
        disabled={retrying}
        onClick={() => startRetrying(() => router.refresh())}
        className="rounded-lg border border-border bg-muted px-6 py-3 font-karantina text-2xl tracking-wide text-foreground uppercase transition-[filter] hover:brightness-125 cursor-pointer disabled:animate-pulse disabled:opacity-50"
      >
        {t("tryAgain")}
      </button>
    </div>
  );
}

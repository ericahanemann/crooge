"use client";

import { Menu } from "@base-ui/react/menu";
import { Globe } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";

const localeLabels: Record<string, string> = {
  en: "EN",
  "pt-BR": "PT",
};

/** globe icon dropdown for switching locale (en/pt)
 *
 * navigates to the same page in the new locale via the i18n-aware `router.replace`,
 * which also resolves any localized pathname (e.g. "/monthly" → "/mensal").
 */
export function LanguageToggle() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const { status, updateProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [switching, startSwitching] = useTransition();

  function switchLocale(next: string) {
    if (next === locale) {
      setOpen(false);
      return;
    }
    startSwitching(async () => {
      setFailed(false);
      // Signed-out visitors (auth pages) have no account to save it to.
      if (status === "authenticated") {
        try {
          // Before the switch, which remounts the page: an error that came
          // back after it would never be seen. Through `useAuth` and not
          // the raw action, so that `AuthContext.user.locale`, which
          // `PreferencesCard` shows, changes too.
          await updateProfile({ locale: next as Locale });
        } catch {
          setFailed(true);
          return;
        }
      }
      setOpen(false);
      router.replace(pathname, { locale: next });
    });
  }

  return (
    <Menu.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setFailed(false);
      }}
    >
      <Menu.Trigger
        aria-label={t("changeLanguage")}
        className="inline-flex size-8 items-center justify-center rounded-lg text-foreground/70 hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
      >
        <Globe size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={4}
          className="z-50"
        >
          <Menu.Popup className="min-w-18 bg-card border border-border rounded-md shadow-lg overflow-hidden">
            {routing.locales.map((l) => (
              <Menu.Item
                key={l}
                // Stays open while it saves, to say so if it fails.
                closeOnClick={false}
                disabled={switching}
                onClick={() => switchLocale(l)}
                className={cn(
                  "block w-full px-4 py-2.5 text-left font-karantina text-base tracking-wide transition-colors hover:bg-muted data-highlighted:bg-muted cursor-default outline-none data-disabled:opacity-50",
                  l === locale ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {localeLabels[l]}
              </Menu.Item>
            ))}
            {failed && (
              <p
                role="alert"
                className="max-w-40 px-4 pb-2.5 font-sans text-xs text-destructive"
              >
                {t("languageNotSaved")}
              </p>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

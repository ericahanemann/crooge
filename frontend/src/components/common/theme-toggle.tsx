"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";

/**
 * sun/moon icon button that flips light/dark mode
 *
 * the server already sets the `dark` class on `<html>` from the `theme` cookie,
 * so this component doesn't own the source of truth
 *
 * the icon is picked by CSS (`dark:` variant) rather than mirrored into React
 * state: the server-rendered HTML already shows the right icon, with no
 * blank-until-mounted placeholder, and it stays correct when something else
 * (`PreferencesCard`) flips the class. The click handler reads the class at
 * click time for the same reason
 */
export function ThemeToggle() {
  const t = useTranslations("nav");
  const { updateProfile } = useAuth();

  function toggle() {
    const next = !document.documentElement.classList.contains("dark");
    const theme = next ? "dark" : "light";
    document.documentElement.classList.toggle("dark", next);
    // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API not yet widely supported
    document.cookie = `theme=${theme};path=/;max-age=31536000;SameSite=Lax`;
    // Account-scoped sync, best-effort — the toggle above is instant and
    // never waits on this; signed-out visitors just update the cookie, same
    // as before (`updateProfile` no-ops without a session). Routed through
    // `useAuth`'s `updateProfile` (not the raw action) so it also updates
    // `AuthContext.user`, keeping `PreferencesCard`'s theme control in sync
    // instead of only the DB/cookie.
    updateProfile({ theme }).catch(() => {});
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={t("toggleTheme")}
      className="cursor-pointer"
    >
      <Sun size={16} className="hidden dark:block" />
      <Moon size={16} className="dark:hidden" />
    </Button>
  );
}

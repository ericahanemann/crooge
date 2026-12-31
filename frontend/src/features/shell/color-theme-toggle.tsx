"use client";

import { Menu } from "@base-ui/react/menu";
import { Palette } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { COLOR_THEME_OPTIONS, type ColorThemeKey } from "@/lib/color-themes";
import { cn } from "@/lib/utils";

/**
 * palette icon dropdown for picking the `--highlight` accent color
 *
 * sets `data-color-theme` on `<html>` from a cookie to avoid a flash
 *
 * this component just writes the attribute + cookie on selection. The
 * trigger never depends on the current color, so it renders on the server
 * like any other button (no blank placeholder until mount); only the open
 * menu needs the active key, read from `<html>` each time it opens so it
 * also reflects a change made elsewhere (`PreferencesCard`)
 */
export function ColorThemeToggle() {
  const t = useTranslations("nav");
  const tColor = useTranslations("colorThemes");
  const { updateProfile } = useAuth();
  const [colorTheme, setColorTheme] = useState<ColorThemeKey | null>(null);

  function switchColor(key: ColorThemeKey) {
    document.documentElement.setAttribute("data-color-theme", key);
    setColorTheme(key);
    // biome-ignore lint/suspicious/noDocumentCookie: cookie needed for SSR theme persistence
    document.cookie = `color-theme=${key};path=/;max-age=31536000;SameSite=Lax`;
    // Account-scoped sync, best-effort, routed through `useAuth`'s
    // `updateProfile` — see the matching comment in `ThemeToggle`.
    updateProfile({ colorTheme: key }).catch(() => {});
  }

  return (
    <Menu.Root
      onOpenChange={(open) => {
        if (!open) return;
        setColorTheme(
          (document.documentElement.getAttribute(
            "data-color-theme",
          ) as ColorThemeKey | null) ?? "pink",
        );
      }}
    >
      <Menu.Trigger
        aria-label={t("changeAccentColor")}
        className="inline-flex size-8 items-center justify-center rounded-lg text-foreground/70 hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
      >
        <Palette size={16} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="end"
          sideOffset={4}
          className="z-50"
        >
          <Menu.Popup className="min-w-30 bg-card border border-border rounded-md shadow-lg overflow-hidden">
            {COLOR_THEME_OPTIONS.map((opt) => (
              <Menu.Item
                key={opt.key}
                onClick={() => switchColor(opt.key)}
                className={cn(
                  "flex items-center gap-2.5 w-full px-4 py-2.5 text-left font-karantina text-base tracking-wide transition-colors hover:bg-muted data-highlighted:bg-muted cursor-default outline-none",
                  opt.key === colorTheme
                    ? "text-foreground"
                    : "text-muted-foreground",
                )}
              >
                <span
                  className="size-3 rounded-full shrink-0"
                  style={{ backgroundColor: opt.hex }}
                />
                {tColor(opt.key)}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

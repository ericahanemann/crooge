// Single source of truth for the `--highlight` accent color options — used
// by both the header's `ColorThemeToggle` and the profile page's
// `PreferencesCard`, so the two never drift out of sync. Their names are in
// the `colorThemes` messages, by key.
export const COLOR_THEME_OPTIONS = [
  { key: "pink", hex: "#f472b6" },
  { key: "violet", hex: "#8b5cf6" },
  { key: "emerald", hex: "#34d399" },
  { key: "amber", hex: "#fbbf24" },
  { key: "sky", hex: "#38bdf8" },
] as const;

export type ColorThemeKey = (typeof COLOR_THEME_OPTIONS)[number]["key"];

import { routing } from "./routing";

export type AppLocale = (typeof routing.locales)[number];
export type CanonicalPath = keyof typeof routing.pathnames;

/**
 * The URL path of a canonical route in one locale: `("/signin", "pt-BR")`
 * → `"/pt-BR/entrar"`. Same result as `getPathname` from next-intl's
 * navigation, without its dependency on `next/navigation`, so the proxy and
 * the metadata routes (sitemap, canonical links) can use it, and so can tests.
 */
export function localizedPath(path: CanonicalPath, locale: AppLocale): string {
  const entry = routing.pathnames[path];
  const slug = typeof entry === "string" ? entry : entry[locale];
  return slug === "/" ? `/${locale}` : `/${locale}${slug}`;
}

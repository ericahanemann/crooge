import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { type AppLocale, localizedPath } from "@/i18n/localized-path";

/**
 * The only pages a signed-out visitor (and so a search engine) can reach:
 * `proxy.ts` redirects everything else to sign-in. These are the pages the
 * sitemap lists and the only ones that get a canonical URL.
 */
export const INDEXABLE_PATHS = ["/signin", "/signup"] as const;
export type IndexablePath = (typeof INDEXABLE_PATHS)[number];

type PageTitleKey =
  | "dashboard"
  | "monthly"
  | "currentStatement"
  | "statementsSummary"
  | "savings"
  | "friends"
  | "profile"
  | "signin"
  | "signup";

/**
 * Builds a page's `generateMetadata`: its translated tab title, which the
 * `[locale]` layout's title template turns into "Monthly · Crooge".
 *
 * Titles live in their own `metadata.titles` namespace instead of reusing
 * the on-page headings, which are uppercase for the Karantina display font
 * and would shout in a browser tab or a search result.
 *
 * Pass `canonicalPath` for an indexable page, so a URL with extra query
 * params (or the unprefixed "/signin" next-intl redirects from) consolidates
 * on one canonical URL per locale. The hreflang alternates are already sent
 * by next-intl's proxy as a `Link` header and listed in the sitemap.
 */
export function pageMetadata(
  key: PageTitleKey,
  options: { canonicalPath?: IndexablePath } = {},
) {
  return async function generateMetadata(): Promise<Metadata> {
    const [locale, t] = await Promise.all([
      getLocale(),
      getTranslations("metadata.titles"),
    ]);
    const { canonicalPath } = options;

    return {
      title: t(key),
      ...(canonicalPath && {
        alternates: {
          canonical: localizedPath(canonicalPath, locale as AppLocale),
        },
      }),
    };
  };
}

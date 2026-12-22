import type { MetadataRoute } from "next";
import { localizedPath } from "@/i18n/localized-path";
import { routing } from "@/i18n/routing";
import { INDEXABLE_PATHS } from "@/lib/metadata";
import { SITE_URL } from "@/lib/site";

/**
 * One entry per indexable page and locale, each listing every translation of
 * itself as an hreflang alternate, so search engines pair "/en/signin" with
 * "/pt-BR/entrar" instead of treating them as unrelated pages.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_PATHS.flatMap((href) => {
    const languages = Object.fromEntries(
      routing.locales.map((locale) => [
        locale,
        new URL(localizedPath(href, locale), SITE_URL).toString(),
      ]),
    );

    return routing.locales.map((locale) => ({
      url: languages[locale],
      alternates: { languages },
    }));
  });
}

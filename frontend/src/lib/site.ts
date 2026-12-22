/**
 * The public origin the app is served from (e.g.
 * "https://crooge.ericahanemann.com.br"). Crawlers and link previews need
 * absolute URLs: `metadataBase` resolves the Open Graph image and canonical
 * links against it, and the sitemap and robots.txt print it as-is.
 *
 * `robots.ts` and `sitemap.ts` are prerendered at build time, so `SITE_URL`
 * must be set in the build environment, not only at runtime. Unset (local
 * dev, CI) it falls back to the dev server's origin.
 */
export const SITE_URL = new URL(
  process.env.SITE_URL ?? "http://localhost:3000",
);

/** The background color of the default (dark) theme, `--background` in `.dark`. */
export const DARK_BACKGROUND = "#0a0a0a";
/** The background color of the light theme, `--background` in `:root`. */
export const LIGHT_BACKGROUND = "#ffffff";

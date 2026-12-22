import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Lets crawlers in everywhere on purpose: the app pages are kept out of
 * search results with a `noindex` meta tag (the `(app)` layout), and a
 * crawler blocked here would never fetch the page to see that tag. Signed-out
 * crawlers get redirected to sign-in anyway.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("/sitemap.xml", SITE_URL).toString(),
  };
}

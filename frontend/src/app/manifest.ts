import type { MetadataRoute } from "next";
import { DARK_BACKGROUND } from "@/lib/site";

/**
 * Makes "Add to Home Screen" install Crooge as a standalone app with its own
 * icon. A manifest can't follow the visitor's language, so it's English. The
 * colors match the default dark theme, which is what the splash screen shows
 * before any page (and so the user's theme cookie) has loaded.
 *
 * The PNG icons are full-bleed squares with the cow inside the maskable safe
 * zone, so the same file serves both purposes.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Crooge",
    short_name: "Crooge",
    description:
      "Track your monthly income and expenses, organize categories and stay ahead of your credit card bills.",
    start_url: "/",
    display: "standalone",
    background_color: DARK_BACKGROUND,
    theme_color: DARK_BACKGROUND,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

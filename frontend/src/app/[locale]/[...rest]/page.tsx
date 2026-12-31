import { notFound } from "next/navigation";

/**
 * Catches every address no other page matches, so the translated
 * `[locale]/not-found.tsx` answers it. Without a route under `[locale]` to
 * match, Next.js falls back to the root `not-found.tsx`, which can only be
 * in English.
 */
export default function UnmatchedPage() {
  notFound();
}

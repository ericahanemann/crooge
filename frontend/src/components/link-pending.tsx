"use client";

import { useLinkStatus } from "next/link";
import { cn } from "@/lib/utils";

/**
 * Shows that a link was followed while its page is on the way. For a card
 * that is a link to the same route with other search params: Next keeps the
 * current page on screen until the new one arrives, without its loading
 * screen, so on a slow connection a tap would seem to do nothing.
 *
 * Goes inside the link, which has to be `relative`. The short delay keeps it
 * from flashing when the page was already there.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      data-pending={pending || undefined}
      className={cn(
        "pointer-events-none absolute inset-0 rounded-[inherit] bg-foreground/10 opacity-0",
        pending && "animate-pulse opacity-100 transition-opacity delay-100",
      )}
    />
  );
}

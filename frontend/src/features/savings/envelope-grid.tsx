import type { ReactNode } from "react";

/**
 * Up to three cards per row, where a row with fewer stretches them to fill
 * it. That's why it's a wrapping flex row and not a CSS grid, whose columns
 * stay empty. The bases are a bit under a half and a third to leave room for
 * the gaps, and growing takes up the rest.
 */
export function EnvelopeGrid({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap gap-5 *:min-w-0 *:grow *:basis-full sm:*:basis-[40%] lg:*:basis-[30%]">
      {children}
    </div>
  );
}

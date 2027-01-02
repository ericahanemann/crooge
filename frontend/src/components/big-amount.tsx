import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * How wide one character of a formatted amount is on average, in em
 * (Nunito Sans Bold: digits are 0.6, separators 0.25). A little high on
 * purpose: too low and the longest amounts still spill.
 */
const CHAR_EM = 0.55;

/**
 * A font size for a formatted amount that never wraps or gets cut: `size`, or
 * as large as its `@container` allows. For amounts in a column whose width
 * isn't known.
 */
export function fitAmount(
  amount: string,
  size: string,
  room = "100cqi",
): string {
  return `min(${size}, ${room} / ${(amount.length * CHAR_EM).toFixed(2)})`;
}

/**
 * A card's main figure: `text-5xl`, or as large as its card allows.
 *
 * An amount never wraps or gets cut, so a long one, or a normal one in a
 * narrow column, used to run past the card's edge. The size comes from the
 * card's width (`cqi`) and the amount's length, so it's right in the server's
 * HTML, with nothing to measure in the browser. The line height stays at
 * 3rem: cards side by side keep their dividers aligned when only one shrinks.
 */
export function BigAmount({
  amount,
  className,
  children,
}: {
  /** Already formatted (`fmtCurrency`). */
  amount: string;
  className?: string;
  /** An icon button right after the amount (`size-8`). */
  children?: ReactNode;
}) {
  const room = children ? "(100cqi - 2.5rem)" : "100cqi";

  return (
    <div className="@container">
      <div className="flex items-center gap-2">
        <p
          className={cn(
            "font-sans text-5xl leading-12 font-bold whitespace-nowrap",
            className,
          )}
          style={{ fontSize: fitAmount(amount, "3rem", room) }}
        >
          {amount}
        </p>
        {children}
      </div>
    </div>
  );
}

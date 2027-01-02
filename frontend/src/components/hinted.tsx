import { type ReactNode, useId } from "react";
import { cn } from "@/lib/utils";

interface HintedProps {
  /** The explanation. Short: nobody should have to read it to use the page. */
  hint: ReactNode;
  children: ReactNode;
  /** What a screen reader calls it: some text, or the id of a heading inside. */
  label?: string;
  labelledBy?: string;
  /** `img` for a drawing, which is then only its label and its hint. */
  role?: "group" | "img";
  side?: "top" | "bottom";
  /** `start` and `end` keep a narrow element at the edge of the screen from pushing the hint out of it. */
  align?: "start" | "center" | "end";
  className?: string;
  hintClassName?: string;
}

/**
 * Something with an explanation that shows up on hover, keyboard focus or a
 * tap, in the style of the month bars' amounts. One inside another only shows
 * its own.
 *
 * Plain server-rendered markup: the `hinted` variant in `globals.css` says
 * when the text is visible. The browser's `title` shows neither on focus nor
 * on a tap, and a tooltip library would be JavaScript for each of them (and
 * Base UI's doesn't open on a tap either).
 */
export function Hinted({
  hint,
  children,
  label,
  labelledBy,
  role = "group",
  side = "top",
  align = "center",
  className,
  hintClassName,
}: HintedProps) {
  const id = useId();
  return (
    // biome-ignore lint/a11y/useAriaPropsSupportedByRole: both roles can have a label
    <div
      role={role}
      tabIndex={0}
      aria-label={label}
      aria-labelledby={labelledBy}
      aria-describedby={id}
      data-hinted=""
      className={cn(
        "relative outline-none focus-visible:ring-3 focus-visible:ring-highlight/50",
        className,
      )}
    >
      {children}
      <span
        role="tooltip"
        id={id}
        className={cn(
          "invisible absolute z-10 w-max max-w-75 rounded-lg border border-border bg-card px-3 py-2 text-left font-sans text-sm font-normal text-foreground opacity-0 shadow-md transition-[opacity,visibility] pointer-events-none",
          // Not right away, or they flash by as the pointer crosses the page.
          "hinted:visible hinted:opacity-100 hinted:delay-200",
          side === "top" ? "bottom-full mb-1.5" : "top-full mt-1.5",
          align === "start" && "left-0",
          align === "center" && "left-1/2 -translate-x-1/2",
          align === "end" && "right-0",
          hintClassName,
        )}
      >
        {hint}
      </span>
    </div>
  );
}

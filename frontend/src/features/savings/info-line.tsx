import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A label and its value at the ends of a line, for the facts under an envelope's total. */
export function InfoLine({
  label,
  highlight,
  children,
}: {
  label: string;
  /** For a value that's good news, like how much it yields. */
  highlight?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-sans">
      <dt className="text-sm text-muted-foreground uppercase">{label}</dt>
      <dd
        className={cn(
          "ml-auto text-right font-semibold",
          highlight && "text-highlight",
        )}
      >
        {children}
      </dd>
    </div>
  );
}

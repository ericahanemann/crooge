import type { ReactNode } from "react";

/** A label and its value at the ends of a line, for the facts under an envelope's total. */
export function InfoLine({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 font-sans">
      <dt className="text-sm text-muted-foreground uppercase">{label}</dt>
      <dd className="ml-auto text-right font-semibold">{children}</dd>
    </div>
  );
}

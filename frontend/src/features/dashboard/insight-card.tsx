import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Hinted } from "@/components/hinted";
import { cn } from "@/lib/utils";

interface InsightCardProps {
  icon: LucideIcon;
  title: string;
  /** What the number means, when the card itself doesn't say. */
  hint?: string;
  /** A total at the end of the title's line. Goes under it when there's no room. */
  total?: string;
  children: ReactNode;
}

const CARD =
  "flex h-full flex-col gap-3.5 rounded-xl border border-border bg-card p-5";

/** One of the dashboard's cards: an icon and a title, then what it found out. */
export function InsightCard({
  icon: Icon,
  title,
  hint,
  total,
  children,
}: InsightCardProps) {
  const titleId = useId();
  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight/10">
            <Icon size={16} strokeWidth={1.5} className="text-highlight" />
          </span>
          <h2
            id={titleId}
            className="font-karantina text-2xl tracking-wide uppercase"
          >
            {title}
          </h2>
        </div>
        {total && <p className="font-sans text-xl">{total}</p>}
      </div>
      {children}
    </>
  );

  return hint ? (
    <Hinted hint={hint} labelledBy={titleId} className={CARD}>
      {content}
    </Hinted>
  ) : (
    <section aria-labelledby={titleId} className={CARD}>
      {content}
    </section>
  );
}

/** What a card is about, and a line under it. */
export function Figure({
  children,
  note,
  className,
}: {
  children: ReactNode;
  note?: string;
  className?: string;
}) {
  return (
    <div className="font-sans">
      <p className={cn("truncate text-3xl font-bold", className)}>{children}</p>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

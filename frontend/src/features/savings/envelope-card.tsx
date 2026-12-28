import { Mail } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import type { Envelope } from "@/lib/types";
import { GoalBar } from "./goal-bar";

/** One envelope on the savings page. The whole card leads to its details. */
export function EnvelopeCard({
  envelope,
  currency,
}: {
  envelope: Envelope;
  currency: string;
}) {
  const { id, name, total, goal } = envelope;
  return (
    <Link
      href={{ pathname: "/savings", query: { envelope: id } }}
      className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5 outline-none transition-colors hover:border-highlight/50 focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight/10">
          <Mail size={16} strokeWidth={1.5} className="text-highlight" />
        </span>
        <h2 className="truncate font-karantina text-2xl tracking-wide uppercase">
          {name}
        </h2>
      </div>
      <p className="font-sans text-3xl font-bold">
        {fmtCurrency(total, currency)}
      </p>
      {goal && (
        <div className="mt-auto">
          <GoalBar total={total} goal={goal} currency={currency} />
        </div>
      )}
    </Link>
  );
}

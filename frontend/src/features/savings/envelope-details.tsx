import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getProfile } from "@/features/auth/queries";
import { Link } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import { EntriesCard } from "./entries-card";
import { EnvelopeMenu, EnvelopeMoneyActions } from "./envelope-actions";
import { GoalBar } from "./goal-bar";
import { getEnvelope } from "./queries";
import { SavingsOverview } from "./savings-overview";
import { TotalsBreakdown } from "./totals-breakdown";

/** One envelope: what's in it, what can be done with it, and its history. An id that doesn't lead anywhere shows every envelope instead. */
export async function EnvelopeDetails({
  id,
  entriesPageSize,
}: {
  id: string;
  entriesPageSize: number;
}) {
  const [t, envelope, { currency }] = await Promise.all([
    getTranslations("savings"),
    getEnvelope(id, entriesPageSize),
    getProfile(),
  ]);
  if (!envelope) return <SavingsOverview />;

  return (
    <div className="space-y-5">
      <Link
        href="/savings"
        className="inline-flex items-center gap-1.5 rounded font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-highlight/50"
      >
        <ArrowLeft size={18} strokeWidth={1.5} />
        {t("back")}
      </Link>

      <section className="flex flex-col gap-3.5 rounded-xl border border-highlight/20 bg-card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-karantina text-3xl tracking-wide uppercase wrap-break-word">
              {envelope.name}
            </h2>
            {envelope.archived && (
              <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 font-sans text-xs text-muted-foreground">
                {t("archivedBadge")}
              </span>
            )}
          </div>
          <EnvelopeMenu envelope={envelope} />
        </div>
        <p className="font-sans text-5xl font-bold text-highlight">
          {fmtCurrency(envelope.total, currency)}
        </p>
        <TotalsBreakdown totals={envelope} currency={currency} />
        {envelope.goal && (
          <GoalBar
            total={envelope.total}
            goal={envelope.goal}
            currency={currency}
            detailed
          />
        )}
        <div className="mt-3">
          <EnvelopeMoneyActions envelope={envelope} />
        </div>
      </section>

      <EntriesCard envelope={envelope} />
    </div>
  );
}

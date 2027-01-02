import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { getProfile } from "@/features/auth/queries";
import { Link } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import { EntriesCard } from "./entries-card";
import { EnvelopeMenu, EnvelopeMoneyActions } from "./envelope-actions";
import { GoalBar } from "./goal-bar";
import { MembersList } from "./members-list";
import { PartSummary } from "./part-summary";
import { getEnvelope } from "./queries";
import { SavingsOverview } from "./savings-overview";

/**
 * One envelope: what's in it, what can be done with it, and its history. A
 * shared one keeps what's everyone's and the user's own part in separate
 * cards, since the buttons only ever change the latter. An id that doesn't
 * lead anywhere shows every envelope instead.
 */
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

  const { shared } = envelope;
  const goal = envelope.goal && (
    <GoalBar
      available={(shared ?? envelope).available}
      goal={envelope.goal}
      currency={currency}
      detailed
    />
  );
  const actions = (
    <div className="mt-3">
      <EnvelopeMoneyActions envelope={envelope} />
    </div>
  );

  const main = (
    <section className="flex flex-col gap-3.5 rounded-xl border border-highlight/20 bg-card p-5">
      {/* On a phone, a name that doesn't fit beside the buttons goes above them. */}
      <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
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
      {shared ? (
        <>
          <div className="font-sans">
            <BigAmount
              amount={fmtCurrency(shared.total, currency)}
              className="text-highlight"
            />
            <p className="mt-1 text-sm text-muted-foreground">
              {t("share.together")}
            </p>
          </div>
          {goal}
          <MembersList envelopeId={envelope.id} shared={shared} />
        </>
      ) : (
        <>
          <PartSummary envelope={envelope} currency={currency} />
          {goal}
          {actions}
        </>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <Link
        href="/savings"
        className="inline-flex items-center gap-1.5 rounded font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors outline-none focus-visible:ring-3 focus-visible:ring-highlight/50"
      >
        <ArrowLeft size={18} strokeWidth={1.5} />
        {t("back")}
      </Link>

      {shared && main}
      {/* Neither needs the whole width. Not stretched to the same height: a long history would leave the other card mostly empty. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-5">
        {shared ? (
          <section className="flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5">
            <h2 className="font-karantina text-2xl tracking-wide uppercase">
              {t("share.yourPart")}
            </h2>
            <PartSummary envelope={envelope} currency={currency} isPart />
            {actions}
          </section>
        ) : (
          main
        )}
        <EntriesCard envelope={envelope} />
      </div>
    </div>
  );
}

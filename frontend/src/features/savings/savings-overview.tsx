import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { BigAmount } from "@/components/big-amount";
import { Disclosure } from "@/components/disclosure";
import { getProfile } from "@/features/auth/queries";
import { fmtCurrency } from "@/lib/format";
import type { Envelope } from "@/lib/types";
import { EnvelopeCard } from "./envelope-card";
import { EnvelopeGrid } from "./envelope-grid";
import { EnvelopeInvitesCard } from "./envelope-invites-card";
import { InfoLine } from "./info-line";
import { NewEmergencyEnvelope } from "./new-emergency-envelope";
import { NewEnvelopeButton } from "./new-envelope-button";
import { getEnvelopeInvites, getEnvelopes } from "./queries";
import { SavingsChart } from "./savings-chart";
import { TotalsBreakdown } from "./totals-breakdown";

/** The savings page's first view: everything the user has put away, then each envelope. */
export async function SavingsOverview() {
  const [
    t,
    { envelopes, months, suggestedEmergencyGoal, ...totals },
    invites,
    { currency },
  ] = await Promise.all([
    getTranslations("savings"),
    getEnvelopes(),
    getEnvelopeInvites(),
    getProfile(),
  ]);
  const open = envelopes.filter((envelope) => !envelope.archived);
  const archived = envelopes.filter((envelope) => envelope.archived);

  const newEmergency = !envelopes.some((envelope) => envelope.emergency) && (
    <NewEmergencyEnvelope suggestedGoal={suggestedEmergencyGoal} />
  );

  const grid = (items: Envelope[], last?: ReactNode) => (
    <EnvelopeGrid>
      {items.map((envelope) => (
        <EnvelopeCard
          key={envelope.id}
          envelope={envelope}
          currency={currency}
        />
      ))}
      {last}
    </EnvelopeGrid>
  );

  return (
    <div className="space-y-5">
      <EnvelopeInvitesCard invites={invites} />

      <section className="flex flex-col gap-3.5 rounded-xl border border-highlight/20 bg-card p-5">
        <div>
          <h2 className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
            {t("totalSaved")}
          </h2>
          <BigAmount
            amount={fmtCurrency(totals.total, currency)}
            className="mt-1 text-highlight"
          />
        </div>
        <TotalsBreakdown totals={totals} currency={currency} />
        {totals.available !== totals.total && (
          <dl>
            <InfoLine label={t("available")}>
              {fmtCurrency(totals.available, currency)}
            </InfoLine>
          </dl>
        )}
        {envelopes.some((e) => e.yield && !e.yield.annualPercent) && (
          <p className="font-sans text-sm text-destructive">
            {t("cdiMissing")}
          </p>
        )}
        <NewEnvelopeButton />
      </section>

      <SavingsChart months={months} currency={currency} />

      {open.length > 0 ? (
        grid(open, newEmergency)
      ) : (
        <>
          <div className="py-8 text-center">
            <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
              {t("empty")}
            </p>
            <p className="mt-1 font-sans text-sm text-muted-foreground">
              {t("emptyHint")}
            </p>
          </div>
          <EnvelopeGrid>{newEmergency}</EnvelopeGrid>
        </>
      )}

      {archived.length > 0 && (
        <Disclosure
          title={t("archivedList", { count: archived.length })}
          triggerClassName="rounded-md py-1 font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors"
        >
          <div className="pt-2">{grid(archived)}</div>
        </Disclosure>
      )}
    </div>
  );
}

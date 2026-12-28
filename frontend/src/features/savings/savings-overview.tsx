import { getTranslations } from "next-intl/server";
import { Disclosure } from "@/components/disclosure";
import { getProfile } from "@/features/auth/queries";
import { fmtCurrency } from "@/lib/format";
import type { Envelope } from "@/lib/types";
import { EnvelopeCard } from "./envelope-card";
import { NewEnvelopeButton } from "./new-envelope-button";
import { getEnvelopes } from "./queries";
import { TotalsBreakdown } from "./totals-breakdown";

/** The savings page's first view: everything the user has put away, then each envelope. */
export async function SavingsOverview() {
  const [t, { envelopes, ...totals }, { currency }] = await Promise.all([
    getTranslations("savings"),
    getEnvelopes(),
    getProfile(),
  ]);
  const open = envelopes.filter((envelope) => !envelope.archived);
  const archived = envelopes.filter((envelope) => envelope.archived);

  const grid = (items: Envelope[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
      {items.map((envelope) => (
        <EnvelopeCard
          key={envelope.id}
          envelope={envelope}
          currency={currency}
        />
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      <p className="font-sans text-sm text-muted-foreground">{t("subtitle")}</p>

      <section className="flex flex-col gap-3.5 rounded-xl border border-highlight/20 bg-card p-5">
        <div>
          <h2 className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
            {t("totalSaved")}
          </h2>
          <p className="mt-1 font-sans text-5xl font-bold text-highlight">
            {fmtCurrency(totals.total, currency)}
          </p>
        </div>
        <TotalsBreakdown totals={totals} currency={currency} />
        <NewEnvelopeButton />
      </section>

      {open.length > 0 ? (
        grid(open)
      ) : (
        <div className="py-8 text-center">
          <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
            {t("empty")}
          </p>
          <p className="mt-1 font-sans text-sm text-muted-foreground">
            {t("emptyHint")}
          </p>
        </div>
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

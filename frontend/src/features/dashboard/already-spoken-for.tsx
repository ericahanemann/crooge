import { useFormatter, useLocale, useTranslations } from "next-intl";
import { BigAmount } from "@/components/big-amount";
import { Hinted } from "@/components/hinted";
import { InfoLine } from "@/features/savings/info-line";
import { fmtCurrency } from "@/lib/format";
import type { Commitments } from "@/lib/types";
import { CommitmentBars } from "./commitment-bars";
import { monthName, previousMonth } from "./dates";

/** With at least two more names than this, the rest become "2 more". */
const MAX_NAMES = 2;

/**
 * The dashboard's headline: how much of this month, and of the next ones, is
 * gone before buying anything.
 */
export function AlreadySpokenFor({
  commitments: { months, typicalIncome, release },
  currency,
}: {
  commitments: Commitments;
  currency: string;
}) {
  const t = useTranslations("dashboard.spokenFor");
  const locale = useLocale();
  const [current] = months;
  if (!current) return null;
  const month = monthName(current.month, locale);

  return (
    <section className="@container rounded-xl border border-highlight/20 bg-card p-5">
      <div className="flex flex-col gap-6 @4xl:flex-row @4xl:gap-10">
        <div className="flex flex-col gap-3.5 @4xl:w-85 @4xl:shrink-0">
          <Hinted hint={t("hint")} side="bottom" className="rounded-md">
            <h2 className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
              {t("title")}
            </h2>
            <BigAmount
              amount={fmtCurrency(current.total, currency)}
              className="mt-1 text-highlight"
            />
            <p className="mt-1 font-sans text-sm text-muted-foreground first-letter:uppercase">
              {typicalIncome
                ? t("monthShare", {
                    month,
                    percent: Math.round((current.total / typicalIncome) * 100),
                  })
                : month}
            </p>
          </Hinted>
          <div className="h-px bg-border" />
          <dl className="space-y-2 text-sm">
            {(["recurring", "cardBills", "installments"] as const).map(
              (kind) => (
                <InfoLine key={kind} label={t(kind)}>
                  {fmtCurrency(current[kind], currency)}
                </InfoLine>
              ),
            )}
          </dl>
          {release && (
            <>
              <div className="h-px bg-border" />
              <ReleaseLine release={release} currency={currency} />
            </>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3.5">
          <h3 className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
            {t("nextMonths")}
          </h3>
          <CommitmentBars
            months={months}
            typicalIncome={typicalIncome}
            currency={currency}
          />
        </div>
      </div>
    </section>
  );
}

/** The next month with something paid off, and how much that frees. */
function ReleaseLine({
  release: { month, amount, descriptions },
  currency,
}: {
  release: NonNullable<Commitments["release"]>;
  currency: string;
}) {
  const t = useTranslations("dashboard.spokenFor");
  const locale = useLocale();
  const format = useFormatter();

  const others = descriptions.length - MAX_NAMES;
  const items = format.list(
    others > 1
      ? [...descriptions.slice(0, MAX_NAMES), t("more", { count: others })]
      : descriptions,
  );
  return (
    <Hinted
      hint={t("paidOff", {
        count: descriptions.length,
        items,
        month: monthName(previousMonth(month), locale),
      })}
      className="rounded-md"
    >
      <dl className="text-sm">
        <InfoLine
          label={t("freeFrom", { month: monthName(month, locale) })}
          highlight
        >
          +{fmtCurrency(amount, currency)}
        </InfoLine>
      </dl>
    </Hinted>
  );
}

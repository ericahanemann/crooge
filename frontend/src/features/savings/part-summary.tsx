import { useLocale, useTranslations } from "next-intl";
import { BigAmount } from "@/components/big-amount";
import { fmtCurrency, fmtDate, fmtPercent } from "@/lib/format";
import type { EnvelopeDetail } from "@/lib/types";
import { UpdateValueButton } from "./envelope-actions";
import { InfoLine } from "./info-line";
import { TotalsBreakdown } from "./totals-breakdown";
import { yearlyYield } from "./yearly-yield";

/** Everything about the user's own money in an envelope: how much, where it came from, what it yields and what's left after taxes. */
export function PartSummary({
  envelope,
  currency,
  isPart,
}: {
  envelope: EnvelopeDetail;
  currency: string;
  /** Of a shared envelope: the big number is everyone's then, so this one is smaller. */
  isPart?: boolean;
}) {
  const t = useTranslations("savings");
  const locale = useLocale();
  const { total, available, yield: cdiYield, availableFrom } = envelope;

  return (
    <>
      <div className="font-sans">
        {isPart ? (
          <div className="flex items-center gap-2">
            <p className="text-3xl font-bold">{fmtCurrency(total, currency)}</p>
            <UpdateValueButton envelope={envelope} />
          </div>
        ) : (
          <BigAmount
            amount={fmtCurrency(total, currency)}
            className="text-highlight"
          >
            <UpdateValueButton envelope={envelope} />
          </BigAmount>
        )}
      </div>
      <TotalsBreakdown totals={envelope} currency={currency} />
      {(cdiYield || available !== total) && (
        <dl className="flex flex-col gap-1 border-t border-border pt-3.5">
          <InfoLine label={t("available")}>
            {fmtCurrency(available, currency)}
          </InfoLine>
          {cdiYield && (
            <InfoLine label={t("yieldLabel")} highlight>
              {cdiYield.annualPercent
                ? t("cdiAnnual", {
                    percent: fmtPercent(cdiYield.cdiPercent, locale),
                    annual: fmtPercent(
                      yearlyYield(cdiYield.cdiPercent, cdiYield.annualPercent),
                      locale,
                    ),
                  })
                : t("cdiPercent", {
                    percent: fmtPercent(cdiYield.cdiPercent, locale),
                  })}
            </InfoLine>
          )}
          {availableFrom && (
            <InfoLine label={t("availableFrom")}>
              {fmtDate(availableFrom, locale)}
            </InfoLine>
          )}
        </dl>
      )}
      {cdiYield && !cdiYield.annualPercent && (
        <p className="font-sans text-sm text-destructive">{t("cdiMissing")}</p>
      )}
    </>
  );
}

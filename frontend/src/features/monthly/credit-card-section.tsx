import { ArrowRight } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { getProfile } from "@/features/auth/queries";
import { CardVisual } from "@/features/credit-cards/cards/card-visual";
import { getCreditCardDueBills } from "@/features/credit-cards/queries";
import { Link } from "@/i18n/navigation";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type { CreditCardBillStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_LABEL_KEYS = {
  paid: "billStatusPaid",
  current: "billStatusCurrent",
  overdue: "billStatusClosed",
  future: "billStatusFuture",
} as const satisfies Record<CreditCardBillStatus, string>;

interface CreditCardSectionProps {
  /** "YYYY-MM" — the month the page is showing. */
  month: string;
}

/**
 * credit card bento tile on the monthly page
 *
 * shows the bill *due* in `month` — the one that hits the balance that
 * month (a bill materializes into the account on its due date, see
 * `materialize-bill-transaction.ts`), so this tile and the Balance/Spending
 * cards above it always describe the same money. Each bill carries its own
 * stored closing/due dates, so a month from before a card's schedule was
 * edited still shows the dates it actually had.
 *
 * fetches its own data (`getCreditCardDueBills`) rather than receiving
 * props, and shows the user's first (oldest) card. The backend picks the
 * bill due in `month` and sums the unpaid ones after it, so this tile no
 * longer downloads the card's whole bill history to show one row. Renders
 * nothing if the user has no card yet; a month with no bill due shows a
 * zero amount and no dates
 */
export async function CreditCardSection({ month }: CreditCardSectionProps) {
  const [t, locale, dueBills, profile] = await Promise.all([
    getTranslations("monthly"),
    getLocale(),
    getCreditCardDueBills(month),
    getProfile(),
  ]);

  const [first] = dueBills;
  if (!first) return null;
  const { card, bill, upcomingTotal: upcomingBills } = first;

  const fmtDate = (dateStr: string | undefined) =>
    dateStr
      ? parseLocalDate(dateStr).toLocaleDateString(toIntlLocale(locale), {
          month: "short",
          day: "numeric",
        })
      : "—";

  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex flex-col md:flex-row gap-7">
        {/* mobile: landscape card, full width */}
        <div className="w-full aspect-[1.587] md:hidden">
          <CardVisual name={card.name} brand={card.brand} />
        </div>
        {/* desktop: portrait card */}
        <div
          className="hidden md:block w-36 shrink-0"
          style={{ aspectRatio: "0.63" }}
        >
          <CardVisual name={card.name} brand={card.brand} />
        </div>
        <div className="flex-1 flex flex-col md:justify-between">
          <div>
            {/* The amount drops to its own line only when it can't sit next to
                the label at the label's narrowest (`flex-1` makes that the
                width the wrap is decided on): a five-figure bill next to
                "FATURA DO MÊS" and its badge used to run past the card's
                padding on a phone. */}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 py-3">
              <span className="flex flex-1 items-center gap-2 font-sans text-sm text-muted-foreground uppercase">
                {t("monthBill")}
                {bill && (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 font-sans text-xs",
                      bill.status === "paid"
                        ? "bg-highlight/10 text-highlight"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {t(STATUS_LABEL_KEYS[bill.status])}
                  </span>
                )}
              </span>
              <span className="ml-auto font-sans text-3xl font-bold text-foreground">
                {fmtCurrency(bill?.amount ?? 0, profile.currency)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex items-baseline justify-between py-3">
              <span className="font-sans text-sm text-muted-foreground uppercase">
                {t("closingDate")}
              </span>
              <span className="font-sans text-base font-semibold text-foreground">
                {fmtDate(bill?.closingDate)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex items-baseline justify-between py-3">
              <span className="font-sans text-sm text-muted-foreground uppercase">
                {t("dueDate")}
              </span>
              <span className="font-sans text-base font-semibold text-foreground">
                {fmtDate(bill?.dueDate)}
              </span>
            </div>
            <div className="h-px bg-border" />
            <div className="flex items-baseline justify-between py-3">
              <span className="font-sans text-sm text-muted-foreground uppercase">
                {t("upcoming")}
              </span>
              <span className="font-sans text-base font-semibold text-muted-foreground">
                {fmtCurrency(upcomingBills, profile.currency)}
              </span>
            </div>
          </div>
          <div className="flex justify-end">
            <Link
              href="/credit-cards/current-bill"
              className="flex items-center gap-1.5 font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors"
            >
              {t("viewDetails")}
              <ArrowRight size={14} strokeWidth={1.5} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

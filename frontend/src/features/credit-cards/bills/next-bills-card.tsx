import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { getProfile } from "@/features/auth/queries";
import { fmtCurrency } from "@/lib/format";
import type { CreditCardBill } from "@/lib/types";
import { PayEarlyDialog } from "./pay-early-dialog";

interface NextBillsCardProps {
  cardId: string;
  available: number;
  futureBills: CreditCardBill[];
}

/** bento tile showing the total of all upcoming (future-status) bills + available credit + "antecipar" (pay early) cta, pairs with `CurrentBillCard` on the current bill page */
export async function NextBillsCard({
  cardId,
  available,
  futureBills,
}: NextBillsCardProps) {
  const [t, profile] = await Promise.all([
    getTranslations("creditCards"),
    getProfile(),
  ]);
  const futureTotal = futureBills.reduce((sum, b) => sum + b.amount, 0);

  return (
    <div className="bg-card border border-border rounded-xl p-5 flex flex-col gap-3.5">
      <div>
        <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
          {t("nextStatements")}
        </p>
        <BigAmount
          amount={fmtCurrency(futureTotal, profile.currency)}
          className="mt-1"
        />
      </div>
      <div className="h-px bg-border" />
      <div className="flex items-baseline justify-between">
        <p className="font-sans text-sm text-muted-foreground uppercase">
          {t("available")}
        </p>
        <p className="font-sans text-xl font-semibold text-highlight">
          {fmtCurrency(available, profile.currency)}
        </p>
      </div>
      <div className="mt-auto">
        <PayEarlyDialog cardId={cardId} futureBills={futureBills} />
      </div>
    </div>
  );
}

import { getTranslations } from "next-intl/server";
import { BigAmount } from "@/components/big-amount";
import { getProfile } from "@/features/auth/queries";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type { CreditCardBill } from "@/lib/types";
import { AddCardExpenseDialog } from "./add-card-expense-dialog";

interface CurrentBillCardProps {
  cardId: string;
  bill: CreditCardBill;
  locale: string;
}

/** bento tile showing the current open statement (amount + closing/due dates) plus an "add transaction" cta, used on the current bill page */
export async function CurrentBillCard({
  cardId,
  bill,
  locale,
}: CurrentBillCardProps) {
  const [t, profile] = await Promise.all([
    getTranslations("creditCards"),
    getProfile(),
  ]);

  const fmt = (dateStr: string) =>
    parseLocalDate(dateStr).toLocaleDateString(toIntlLocale(locale), {
      month: "short",
      day: "numeric",
    });

  return (
    <div className="bg-card border border-border rounded-xl p-5 flex flex-col gap-3.5">
      <div>
        <p className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
          {t("currentStatement")}
        </p>
        <BigAmount
          amount={fmtCurrency(bill.amount, profile.currency)}
          className="mt-1"
        />
      </div>
      <div className="h-px bg-border" />
      <div className="flex items-baseline justify-between">
        <p className="font-sans text-sm text-muted-foreground uppercase">
          {t("closingDate")}
        </p>
        <p className="font-sans text-base font-semibold text-foreground">
          {fmt(bill.closingDate)}
        </p>
      </div>
      <div className="h-px bg-border" />
      <div className="flex items-baseline justify-between">
        <p className="font-sans text-sm text-muted-foreground uppercase">
          {t("dueDate")}
        </p>
        <p className="font-sans text-base font-semibold text-foreground">
          {fmt(bill.dueDate)}
        </p>
      </div>
      <div className="mt-auto">
        <AddCardExpenseDialog
          cardId={cardId}
          billMonth={bill.month}
          triggerLabel={t("addTransaction")}
        />
      </div>
    </div>
  );
}

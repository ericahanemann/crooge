"use client";

import { CalendarClock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { MoneyInput } from "@/components/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { payCreditCardBillAction } from "@/features/credit-cards/actions";
import { attempt } from "@/lib/attempt";
import { fmtCurrency, toIntlLocale } from "@/lib/format";
import type { CreditCardBill } from "@/lib/types";
import { cn, parseAmountInput } from "@/lib/utils";

/**
 * @prop cardId - the card whose bills are being paid early
 * @prop futureBills - bills eligible for early payment (status "future"); from `NextBillsCard` this is all of them, from `BillChartCard` it's just the selected one
 * @prop compact - auto-width `px-5 py-2` trigger (for inline placement in `BillChartCard`'s header) instead of the default full-width card cta
 */
interface PayEarlyDialogProps {
  cardId: string;
  futureBills: CreditCardBill[];
  compact?: boolean;
}

/** "antecipar" (pay a future bill early) dialog */
export function PayEarlyDialog({
  cardId,
  futureBills,
  compact = false,
}: PayEarlyDialogProps) {
  const t = useTranslations("creditCards");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(
          "rounded-lg bg-muted text-foreground border border-border font-karantina text-2xl tracking-wide uppercase hover:brightness-125 transition-[filter] cursor-pointer",
          compact ? "px-5 py-2" : "w-full py-3",
        )}
      >
        <span className="flex items-center justify-center gap-2">
          <CalendarClock size={16} strokeWidth={1.5} />
          {t("anticipate")}
        </span>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("dialogAnteciparTitle")}</DialogTitle>
        {futureBills.length > 0 ? (
          <PayEarlyForm
            cardId={cardId}
            futureBills={futureBills}
            onClose={() => setOpen(false)}
          />
        ) : (
          <p className="font-sans text-sm text-muted-foreground">
            {t("noNextStatements")}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

/**
 * Pick one or more upcoming bills, confirm/adjust the amount, submit.
 * Mounted only while the dialog is open, which is what resets it.
 *
 * one `POST .../bills/:month/pay` call per selected bill. The edited `amount`
 * only overrides the backend's computed total when exactly one bill is
 * selected — with several selected there's no unambiguous way to split a
 * single custom total across them, so each is paid at its own amount, and
 * the field only shows their sum.
 *
 * @state selected - set of bill `month` keys the user has checked
 * @state amount - payment amount; auto-fills to the sum of `selected` bills whenever the selection changes, but stays user-editable afterward while there is just one
 */
function PayEarlyForm({
  cardId,
  futureBills,
  onClose,
}: {
  cardId: string;
  futureBills: CreditCardBill[];
  onClose: () => void;
}) {
  const t = useTranslations("creditCards");
  const tc = useTranslations("dialogs.common");
  const locale = useLocale();
  const router = useRouter();
  // Read directly from the auth context rather than threaded as a prop —
  // same precedent as `locale` above (`useLocale()`), which this
  // client component also reads directly instead of receiving from a
  // server-component parent.
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [amount, setAmount] = useState("");
  const [amountError, setAmountError] = useState<string | null>(null);
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Prefills the amount with the selected bills' total along with the
  // selection itself, not in an effect watching the total: one render per
  // click instead of two, and the user's own edits to the field are only
  // overwritten by an actual selection change.
  function select(months: Set<string>) {
    setSelected(months);
    setAmountError(null);

    const total = futureBills
      .filter((b) => months.has(b.month))
      .reduce((sum, b) => sum + b.amount, 0);
    if (total > 0) setAmount(total.toFixed(2));
  }

  function toggleBill(month: string) {
    const next = new Set(selected);
    if (!next.delete(month)) next.add(month);
    select(next);
  }

  function formatMonth(month: string): string {
    const [year, mon] = month.split("-").map(Number) as [number, number];
    return new Date(year, mon - 1, 1).toLocaleString(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    });
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const months = [...selected];
    if (months.length === 0) return;

    const override = months.length === 1 ? parseAmountInput(amount) : undefined;
    if (override !== undefined && !(override > 0)) {
      setAmountError(tc("errorPositive"));
      return;
    }
    setAmountError(null);

    startSubmitting(async () => {
      setSubmitError(null);
      const results = await Promise.all(
        months.map((month) =>
          attempt(payCreditCardBillAction(cardId, month, override), {
            ok: false,
            message: "",
          }),
        ),
      );
      const failed = months.filter((_, i) => !results[i]?.ok);

      // In one transition, so the dialog closes once the bills show as paid.
      startSubmitting(() => {
        // Some may have gone through even if others didn't. Those have to be
        // unselected, or trying again would always fail: the backend refuses
        // a bill that's already paid.
        if (failed.length < months.length) router.refresh();
        if (failed.length === 0) {
          onClose();
          return;
        }
        if (failed.length < months.length) select(new Set(failed));
        setSubmitError(tc("errorGeneric"));
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <p className="font-sans text-sm text-muted-foreground uppercase">
          {t("selectStatements")}
        </p>
        <div className="flex flex-col gap-2">
          {futureBills.map((bill) => (
            // biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders a native input under the hood
            <label
              key={bill.month}
              className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5 cursor-pointer hover:border-foreground/30 transition-colors"
            >
              <span className="flex items-center gap-2.5">
                <Checkbox
                  checked={selected.has(bill.month)}
                  onCheckedChange={() => toggleBill(bill.month)}
                />
                <span className="font-sans text-sm text-foreground">
                  {formatMonth(bill.month)}
                </span>
              </span>
              <span className="font-sans text-sm font-semibold text-foreground">
                {fmtCurrency(bill.amount, currency)}
              </span>
            </label>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="pay-early-amount"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {tc("amount")}
          </label>
          <MoneyInput
            id="pay-early-amount"
            {...fieldErrorProps("pay-early-amount", amountError)}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            disabled={selected.size > 1}
            currency={currency}
          />
          <FieldError fieldId="pay-early-amount" error={amountError} />
        </div>
      </div>

      {submitError && <p className="text-xs text-destructive">{submitError}</p>}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton
          type="submit"
          disabled={submitting || selected.size === 0}
        >
          {t("confirm")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

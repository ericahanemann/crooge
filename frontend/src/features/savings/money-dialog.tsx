"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { MoneyInput } from "@/components/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-provider";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import { fmtCurrency, fmtDate, todayISO } from "@/lib/format";
import type { EnvelopeDetail, EnvelopeEntry } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import {
  depositAction,
  setValueAction,
  updateEntryAction,
  withdrawAction,
} from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { FormField } from "./form-field";
import { withdrawalTax } from "./withdrawal-tax";

/**
 * - `deposit` / `withdraw`: moves money between the envelope and a month.
 * - `value`: corrects how much there is. No date, it's about now.
 * - `edit`: changes an entry's amount and date.
 */
export type MoneyDialogMode =
  | { kind: "deposit" | "withdraw" | "value" }
  | { kind: "edit"; entry: EnvelopeEntry };

const TITLE = {
  deposit: "deposit",
  withdraw: "withdraw",
  value: "updateValue",
  edit: "form.entryTitle",
} as const;

const DESCRIPTION = {
  deposit: "form.depositDescription",
  withdraw: "form.withdrawDescription",
  value: "form.valueDescription",
} as const;

interface MoneyDialogProps {
  mode: MoneyDialogMode;
  envelope: EnvelopeDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Every change to the money in an envelope: they all come down to an amount and a date. */
export function MoneyDialog({
  mode,
  envelope,
  open,
  onOpenChange,
}: MoneyDialogProps) {
  const t = useTranslations("savings");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t(TITLE[mode.kind])}</DialogTitle>
        <MoneyForm
          mode={mode}
          envelope={envelope}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, which is what resets it. */
function MoneyForm({
  mode,
  envelope,
  onClose,
}: {
  mode: MoneyDialogMode;
  envelope: EnvelopeDetail;
  onClose: () => void;
}) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();
  const entry = mode.kind === "edit" ? mode.entry : undefined;

  const [amount, setAmount] = useState(
    entry ? Math.abs(entry.amount).toFixed(2) : "",
  );
  const [date, setDate] = useState(entry?.date ?? todayISO());
  const [everything, setEverything] = useState(false);
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({});
  const [submitError, setSubmitError] = useState<EnvelopeErrorCode | null>(
    null,
  );
  const [submitting, startSubmitting] = useTransition();
  const locale = useLocale();
  const available = fmtCurrency(envelope.available, currency);
  const isToday = date === todayISO();
  const typed = amount.trim() ? parseAmountInput(amount) : Number.NaN;
  // Both the tax and what's available were worked out for today.
  const tax =
    mode.kind === "withdraw" && isToday && typed > 0
      ? withdrawalTax(typed, envelope.withdrawable)
      : 0;

  function submit(value: number) {
    const { id } = envelope;
    switch (mode.kind) {
      case "deposit":
        return depositAction(id, { amount: value, date });
      case "withdraw":
        return withdrawAction(id, { amount: value, date, everything });
      case "value":
        return setValueAction(id, { value, date: todayISO() });
      case "edit":
        return updateEntryAction(id, mode.entry.id, { amount: value, date });
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const value = typed;
    const nextErrors: typeof errors = {};
    // An envelope can turn out to be worth nothing, but moving nothing
    // isn't a movement.
    if (!(value >= (mode.kind === "value" ? 0 : 0.01))) {
      nextErrors.amount = tc("errorPositive");
    } else if (
      mode.kind === "withdraw" &&
      !everything &&
      isToday &&
      value > envelope.available
    ) {
      nextErrors.amount = t("form.errorTooMuch", { amount: available });
    }
    if (!date) nextErrors.date = tc("errorRequired");
    // Both are "YYYY-MM-DD", which sorts as text.
    else if (date > todayISO()) nextErrors.date = t("form.errorFutureDate");
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(submit(value), FAILED_REQUEST);
      // In one transition, so the dialog closes once the page is up to date.
      startSubmitting(() => {
        if (!result.ok) {
          setSubmitError(result.code);
          return;
        }
        router.refresh();
        onClose();
      });
    });
  }

  const amountLabel =
    mode.kind === "value"
      ? t("form.value")
      : everything
        ? t("form.received")
        : t("form.amount");

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      {mode.kind !== "edit" && (
        <p className="font-sans text-sm text-muted-foreground">
          {t(DESCRIPTION[mode.kind])}
        </p>
      )}

      <div className="flex flex-col gap-3.5">
        <div className={mode.kind === "value" ? "" : "grid grid-cols-2 gap-3"}>
          <FormField
            id="money-amount"
            label={amountLabel}
            error={errors.amount}
          >
            <MoneyInput
              id="money-amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              currency={currency}
            />
          </FormField>
          {mode.kind !== "value" && (
            <FormField
              id="money-date"
              label={t("form.date")}
              error={errors.date}
            >
              <Input
                id="money-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </FormField>
          )}
        </div>

        {mode.kind === "value" && (
          <p className="font-sans text-sm text-muted-foreground">
            {t("form.valueRecorded", {
              amount: fmtCurrency(envelope.total, currency),
            })}
          </p>
        )}
        {mode.kind === "withdraw" && (
          <>
            <p className="font-sans text-sm text-muted-foreground">
              {t("form.available", { amount: available })}
            </p>
            {/* biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders a native input under the hood */}
            <label className="flex items-center gap-2 font-sans text-sm cursor-pointer">
              <Checkbox
                checked={everything}
                onCheckedChange={(checked) => {
                  setEverything(checked);
                  if (checked) setAmount(envelope.available.toFixed(2));
                }}
              />
              {t("form.everything")}
            </label>
            {everything && (
              <p className="font-sans text-xs text-muted-foreground">
                {t("form.everythingHint", { amount: available })}
              </p>
            )}
            {tax > 0 && (
              <p className="font-sans text-sm text-muted-foreground">
                {t("form.taxHint", { amount: fmtCurrency(tax, currency) })}
              </p>
            )}
            {envelope.availableFrom && date < envelope.availableFrom && (
              <p className="font-sans text-sm text-foreground">
                {t("form.tooEarly", {
                  date: fmtDate(envelope.availableFrom, locale),
                })}
              </p>
            )}
          </>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-xs text-destructive">
          {t(`errors.${submitError}`)}
        </p>
      )}

      <div className="flex justify-end gap-3">
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {tc("save")}
        </DialogPrimaryButton>
      </div>
    </form>
  );
}

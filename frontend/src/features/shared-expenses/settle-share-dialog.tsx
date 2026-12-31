"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-provider";
import { CategorySelect } from "@/features/categories/category-select";
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import { fmtCurrency, todayISO } from "@/lib/format";
import type { SharedExpense } from "@/lib/types";
import {
  addShareExpenseAction,
  payShareAction,
  receiveShareAction,
} from "./actions";
import { FAILED_REQUEST, needsRefresh, type ShareErrorCode } from "./errors";

/**
 * - `pay`: the friend paid. Asks for the date and one of their categories.
 * - `receive`: the owner got the money. Only the date, since the income has
 *   a category of its own.
 * - `expense`: the friend adds the expense for a share the owner had marked
 *   as received.
 */
export type SettleMode = "pay" | "receive" | "expense";

const TITLE = {
  pay: "markPaid",
  receive: "markReceived",
  expense: "addExpense",
} as const;

const DESCRIPTION = {
  pay: "payDescription",
  receive: "receiveDescription",
  expense: "expenseDescription",
} as const;

interface SettleShareDialogProps {
  mode: SettleMode;
  share: SharedExpense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettleShareDialog({
  mode,
  share,
  open,
  onOpenChange,
}: SettleShareDialogProps) {
  const t = useTranslations("sharedExpenses");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t(TITLE[mode])}</DialogTitle>
        <SettleShareForm
          mode={mode}
          share={share}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, which is what resets it. */
function SettleShareForm({
  mode,
  share,
  onClose,
}: {
  mode: SettleMode;
  share: SharedExpense;
  onClose: () => void;
}) {
  const t = useTranslations("sharedExpenses");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const router = useRouter();
  const [date, setDate] = useState(todayISO);
  const [errors, setErrors] = useState<{ date?: string; category?: string }>(
    {},
  );
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<ShareErrorCode | null>(null);
  const picker = useCategoryPicker("expense");
  const needsCategory = mode !== "receive";

  function submit() {
    const { id, amount } = share;
    const category = picker.value ?? "";
    switch (mode) {
      case "pay":
        return payShareAction(id, { amount, date, category });
      case "receive":
        return receiveShareAction(id, { amount, date });
      case "expense":
        return addShareExpenseAction(id, { date, category });
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextErrors: typeof errors = {};
    if (!date) nextErrors.date = tc("errorRequired");
    // Both are "YYYY-MM-DD", which sorts as text.
    else if (date > todayISO()) nextErrors.date = t("errorFutureDate");
    if (needsCategory && !picker.value) {
      nextErrors.category = tc("errorRequired");
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(submit(), FAILED_REQUEST);
      // In one transition, so the dialog closes at the moment the refreshed
      // list shows up, never over a row that looks unpaid.
      startSubmitting(() => {
        if (needsRefresh(result)) router.refresh();
        if (result.ok) onClose();
        else setSubmitError(result.code);
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <p className="font-sans text-sm text-muted-foreground">
        {t(DESCRIPTION[mode], {
          name: share.user.name,
          amount: fmtCurrency(share.amount, user?.currency ?? "BRL"),
          description: share.description,
        })}
      </p>

      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="settle-share-date"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {t("date")}
          </label>
          <Input
            id="settle-share-date"
            {...fieldErrorProps("settle-share-date", errors.date)}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <FieldError fieldId="settle-share-date" error={errors.date} />
        </div>

        {needsCategory && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="settle-share-category"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {t("category")}
            </label>
            <CategorySelect
              id="settle-share-category"
              {...fieldErrorProps("settle-share-category", errors.category)}
              {...picker}
            />
            <FieldError
              fieldId="settle-share-category"
              error={errors.category}
            />
          </div>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-xs text-destructive">
          {t(`errors.${submitError}`)}
        </p>
      )}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {t("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {t("confirm")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

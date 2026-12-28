"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-provider";
import { CategorySelect } from "@/features/categories/category-select";
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { useRouter } from "@/i18n/navigation";
import { fmtCurrency, todayISO } from "@/lib/format";
import type { SharedExpense } from "@/lib/types";
import {
  addShareExpenseAction,
  payShareAction,
  receiveShareAction,
} from "./actions";
import type { ShareErrorCode } from "./errors";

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
  onClose: () => void;
}

/** Only render it while open: closing it is what resets the form. */
export function SettleShareDialog({
  mode,
  share,
  onClose,
}: SettleShareDialogProps) {
  const t = useTranslations("sharedExpenses");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const router = useRouter();
  const [date, setDate] = useState(todayISO);
  const [errors, setErrors] = useState<{ date?: string; category?: string }>(
    {},
  );
  const [submitting, setSubmitting] = useState(false);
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

  async function handleSubmit(event: React.FormEvent) {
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

    setSubmitting(true);
    setSubmitError(null);
    const result = await submit();
    setSubmitting(false);

    // On failure too: it usually means the other person has just changed
    // something, and the new amount is what the user has to check.
    router.refresh();
    if (result.ok) onClose();
    else setSubmitError(result.code);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t(TITLE[mode])}</DialogTitle>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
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
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date}</p>
              )}
            </div>

            {needsCategory && (
              <div className="flex flex-col gap-1.5">
                <span className="font-sans text-sm text-muted-foreground uppercase">
                  {t("category")}
                </span>
                <CategorySelect {...picker} />
                {errors.category && (
                  <p className="text-xs text-destructive">{errors.category}</p>
                )}
              </div>
            )}
          </div>

          {submitError && (
            <p role="alert" className="text-xs text-destructive">
              {t(`errors.${submitError}`)}
            </p>
          )}

          <div className="flex justify-end gap-3">
            <DialogSecondaryButton onClick={onClose}>
              {t("cancel")}
            </DialogSecondaryButton>
            <DialogPrimaryButton type="submit" disabled={submitting}>
              {t("confirm")}
            </DialogPrimaryButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

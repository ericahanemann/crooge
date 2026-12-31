"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { MoneyInput } from "@/components/money-input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { SharedExpense } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import { resendShareAction } from "./actions";
import { FAILED_REQUEST, needsRefresh, type ShareErrorCode } from "./errors";

/** The owner answers a declined share, with the same amount or a corrected one. */
export function ResendShareDialog({
  share,
  open,
  onOpenChange,
}: {
  share: SharedExpense;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("sharedExpenses");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t("resendTitle")}</DialogTitle>
        <ResendShareForm share={share} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, which is what resets it. */
function ResendShareForm({
  share,
  onClose,
}: {
  share: SharedExpense;
  onClose: () => void;
}) {
  const t = useTranslations("sharedExpenses");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const router = useRouter();
  const [amount, setAmount] = useState(share.amount.toFixed(2));
  const [invalid, setInvalid] = useState(false);
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<ShareErrorCode | null>(null);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseAmountInput(amount);
    const isValid = parsed > 0;
    setInvalid(!isValid);
    if (!isValid) return;

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(
        resendShareAction(share.id, parsed),
        FAILED_REQUEST,
      );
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
        {t(
          share.installmentTotal
            ? "resendInstallmentDescription"
            : "resendDescription",
          { name: share.user.name, description: share.description },
        )}
      </p>
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor="resend-share-amount"
          className="font-sans text-sm text-muted-foreground uppercase"
        >
          {t("amount")}
        </label>
        <MoneyInput
          id="resend-share-amount"
          {...fieldErrorProps(
            "resend-share-amount",
            invalid ? tc("errorPositive") : null,
          )}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          currency={user?.currency ?? "BRL"}
        />
        <FieldError
          fieldId="resend-share-amount"
          error={invalid ? tc("errorPositive") : null}
        />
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
          {t("resend")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

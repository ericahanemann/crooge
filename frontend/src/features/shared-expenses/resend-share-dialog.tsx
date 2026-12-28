"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { MoneyInput } from "@/components/money-input";
import {
  Dialog,
  DialogContent,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { useRouter } from "@/i18n/navigation";
import type { SharedExpense } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import { resendShareAction } from "./actions";
import type { ShareErrorCode } from "./errors";

/** The owner answers a declined share, with the same amount or a corrected one. Only render it while open. */
export function ResendShareDialog({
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
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<ShareErrorCode | null>(null);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = parseAmountInput(amount);
    const isValid = parsed > 0;
    setInvalid(!isValid);
    if (!isValid) return;

    setSubmitting(true);
    setSubmitError(null);
    const result = await resendShareAction(share.id, parsed);
    setSubmitting(false);

    router.refresh();
    if (result.ok) onClose();
    else setSubmitError(result.code);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t("resendTitle")}</DialogTitle>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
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
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              currency={user?.currency ?? "BRL"}
            />
            {invalid && (
              <p className="text-xs text-destructive">{tc("errorPositive")}</p>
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
              {t("resend")}
            </DialogPrimaryButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

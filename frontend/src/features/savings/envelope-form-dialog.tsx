"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { MoneyInput } from "@/components/money-input";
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
import { todayISO } from "@/lib/format";
import { MAX_LABEL_LENGTH } from "@/lib/limits";
import type { Envelope } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import { createEnvelopeAction, updateEnvelopeAction } from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { FormField } from "./form-field";

interface EnvelopeFormDialogProps {
  /** The one to edit. Leave out to create one. */
  envelope?: Envelope;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EnvelopeFormDialog({
  envelope,
  open,
  onOpenChange,
}: EnvelopeFormDialogProps) {
  const t = useTranslations("savings.form");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t(envelope ? "editTitle" : "createTitle")}</DialogTitle>
        <EnvelopeForm envelope={envelope} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

interface FormErrors {
  name?: string;
  startingAmount?: string;
  startingDate?: string;
  goalAmount?: string;
}

/** Undefined when left empty, NaN when it isn't a valid amount. */
function optionalAmount(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const amount = parseAmountInput(value);
  return amount >= 0.01 ? amount : Number.NaN;
}

/** Mounted only while the dialog is open, which is what resets it. */
function EnvelopeForm({
  envelope,
  onClose,
}: {
  envelope?: Envelope;
  onClose: () => void;
}) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();

  const [name, setName] = useState(envelope?.name ?? "");
  const [startingAmount, setStartingAmount] = useState("");
  const [startingDate, setStartingDate] = useState(todayISO);
  const [goalAmount, setGoalAmount] = useState(
    envelope?.goal?.amount.toFixed(2) ?? "",
  );
  const [goalDate, setGoalDate] = useState(envelope?.goal?.date ?? "");
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<EnvelopeErrorCode | null>(
    null,
  );
  const [submitting, startSubmitting] = useTransition();

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const starting = optionalAmount(startingAmount);
    const goal = optionalAmount(goalAmount);

    const nextErrors: FormErrors = {};
    if (!name.trim()) nextErrors.name = tc("errorRequired");
    if (Number.isNaN(starting)) {
      nextErrors.startingAmount = t("form.errorAmount");
    }
    if (starting !== undefined) {
      if (!startingDate) nextErrors.startingDate = tc("errorRequired");
      // Both are "YYYY-MM-DD", which sorts as text.
      else if (startingDate > todayISO()) {
        nextErrors.startingDate = t("form.errorFutureDate");
      }
    }
    if (Number.isNaN(goal)) nextErrors.goalAmount = t("form.errorAmount");
    else if (goal === undefined && goalDate) {
      nextErrors.goalAmount = t("form.errorGoalAmount");
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const newGoal =
      goal === undefined
        ? undefined
        : { amount: goal, date: goalDate || undefined };

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(
        envelope
          ? updateEnvelopeAction(envelope.id, { name, goal: newGoal ?? null })
          : createEnvelopeAction({
              name,
              starting:
                starting === undefined
                  ? undefined
                  : { amount: starting, date: startingDate },
              goal: newGoal,
            }),
        FAILED_REQUEST,
      );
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

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3.5">
        <FormField
          id="envelope-name"
          label={t("form.name")}
          error={errors.name}
        >
          <Input
            id="envelope-name"
            maxLength={MAX_LABEL_LENGTH}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("form.namePlaceholder")}
          />
        </FormField>

        {!envelope && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                id="envelope-starting-amount"
                label={t("form.startingAmount")}
                error={errors.startingAmount}
              >
                <MoneyInput
                  id="envelope-starting-amount"
                  value={startingAmount}
                  onChange={(e) => setStartingAmount(e.target.value)}
                  currency={currency}
                />
              </FormField>
              <FormField
                id="envelope-starting-date"
                label={t("form.startingDate")}
                error={errors.startingDate}
              >
                <Input
                  id="envelope-starting-date"
                  type="date"
                  value={startingDate}
                  onChange={(e) => setStartingDate(e.target.value)}
                />
              </FormField>
            </div>
            <p className="font-sans text-xs text-muted-foreground">
              {t("form.startingHint")}
            </p>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField
              id="envelope-goal-amount"
              label={t("form.goalAmount")}
              error={errors.goalAmount}
            >
              <MoneyInput
                id="envelope-goal-amount"
                value={goalAmount}
                onChange={(e) => setGoalAmount(e.target.value)}
                currency={currency}
              />
            </FormField>
            <FormField id="envelope-goal-date" label={t("form.goalDate")}>
              <Input
                id="envelope-goal-date"
                type="date"
                value={goalDate}
                onChange={(e) => setGoalDate(e.target.value)}
              />
            </FormField>
          </div>
          <p className="font-sans text-xs text-muted-foreground">
            {t("form.goalHint")}
          </p>
        </div>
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
          {envelope ? tc("save") : t("form.create")}
        </DialogPrimaryButton>
      </div>
    </form>
  );
}

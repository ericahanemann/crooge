"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { fieldErrorProps } from "@/components/field-error";
import { MoneyInput } from "@/components/money-input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useAuth } from "@/features/auth/auth-provider";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import { todayISO } from "@/lib/format";
import { MAX_CDI_PERCENT, MAX_LABEL_LENGTH } from "@/lib/limits";
import type { Envelope, EnvelopeInvestment, EnvelopeInvite } from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import {
  acceptInviteAction,
  createEnvelopeAction,
  updateEnvelopeAction,
} from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { FormField } from "./form-field";

interface EnvelopeFormDialogProps {
  /** The one to edit. Leave out to create one. */
  envelope?: Envelope;
  /** To join a shared one: asks for the user's own part, and what they'd be showing the others. */
  invite?: EnvelopeInvite;
  /** To create the emergency one: starts with a name, and a goal when there's one to suggest. */
  emergency?: { suggestedGoal?: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function EnvelopeFormDialog({
  envelope,
  invite,
  emergency,
  open,
  onOpenChange,
}: EnvelopeFormDialogProps) {
  const t = useTranslations("savings.form");
  const title = envelope
    ? "editTitle"
    : emergency
      ? "emergencyTitle"
      : "createTitle";
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>
          {invite ? t("joinTitle", { name: invite.name }) : t(title)}
        </DialogTitle>
        <EnvelopeForm
          envelope={envelope}
          invite={invite}
          emergency={emergency}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

interface FormErrors {
  name?: string;
  startingAmount?: string;
  startingDate?: string;
  goalAmount?: string;
  cdiPercent?: string;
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
  invite,
  emergency,
  onClose,
}: Omit<EnvelopeFormDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();

  // A shared one's name and goal are everyone's, and up to its manager.
  const ownsName = !invite && (envelope?.shared?.isManager ?? true);

  const [name, setName] = useState(
    envelope?.name ?? (emergency ? t("emergency.label") : ""),
  );
  const [startingAmount, setStartingAmount] = useState("");
  const [startingDate, setStartingDate] = useState(todayISO);
  const suggestedGoal = emergency?.suggestedGoal?.toFixed(2);
  const [goalAmount, setGoalAmount] = useState(
    envelope?.goal?.amount.toFixed(2) ?? suggestedGoal ?? "",
  );
  const [goalDate, setGoalDate] = useState(envelope?.goal?.date ?? "");
  // Following the CDI is what most savings do, so it's where a new one starts.
  const canYield = currency === "BRL";
  const [yields, setYields] = useState<"cdi" | "nothing">(
    canYield && (!envelope || envelope.yield) ? "cdi" : "nothing",
  );
  const [cdiPercent, setCdiPercent] = useState(
    String(envelope?.yield?.cdiPercent ?? 100),
  );
  const [investment, setInvestment] = useState<EnvelopeInvestment>(
    envelope?.yield?.investment ?? "cdb",
  );
  const [availableFrom, setAvailableFrom] = useState(
    envelope?.availableFrom ?? "",
  );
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
    if (ownsName && !name.trim()) nextErrors.name = tc("errorRequired");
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
    const percent = parseAmountInput(cdiPercent);
    const followsCdi = yields === "cdi";
    if (followsCdi && !(percent >= 0.01 && percent <= MAX_CDI_PERCENT)) {
      nextErrors.cdiPercent = t("form.errorPercent", { max: MAX_CDI_PERCENT });
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const newGoal =
      goal === undefined
        ? undefined
        : { amount: goal, date: goalDate || undefined };
    const newYield = followsCdi
      ? { cdiPercent: percent, investment }
      : undefined;
    const newAvailableFrom = (followsCdi && availableFrom) || undefined;

    startSubmitting(async () => {
      setSubmitError(null);
      const newPart = {
        starting:
          starting === undefined
            ? undefined
            : { amount: starting, date: startingDate },
        yield: newYield,
        availableFrom: newAvailableFrom,
      };
      if (invite) {
        const joined = await attempt(
          acceptInviteAction(invite.id, newPart),
          FAILED_REQUEST,
        );
        startSubmitting(() => {
          if (!joined.ok) {
            setSubmitError(joined.code);
            return;
          }
          onClose();
          router.push({
            pathname: "/savings",
            query: { envelope: joined.envelopeId },
          });
          // The menu's badge counted this invitation.
          router.refresh();
        });
        return;
      }
      const result = await attempt(
        envelope
          ? updateEnvelopeAction(envelope.id, {
              ...(ownsName && { name, goal: newGoal ?? null }),
              yield: newYield ?? null,
              availableFrom: newAvailableFrom ?? null,
            })
          : createEnvelopeAction({
              name,
              goal: newGoal,
              ...newPart,
              ...(emergency && { emergency: true }),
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
        {invite && (
          <p className="font-sans text-sm text-muted-foreground">
            {t("form.joinDescription")}
          </p>
        )}
        {ownsName && (
          <FormField
            id="envelope-name"
            label={t("form.name")}
            error={errors.name}
          >
            <Input
              id="envelope-name"
              {...fieldErrorProps("envelope-name", errors.name)}
              maxLength={MAX_LABEL_LENGTH}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("form.namePlaceholder")}
            />
          </FormField>
        )}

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
                  {...fieldErrorProps(
                    "envelope-starting-amount",
                    errors.startingAmount,
                  )}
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
                  {...fieldErrorProps(
                    "envelope-starting-date",
                    errors.startingDate,
                  )}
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

        {ownsName && (
          <div className="flex flex-col gap-1.5">
            <div className="grid grid-cols-2 gap-3">
              <FormField
                id="envelope-goal-amount"
                label={t("form.goalAmount")}
                error={errors.goalAmount}
              >
                <MoneyInput
                  id="envelope-goal-amount"
                  {...fieldErrorProps(
                    "envelope-goal-amount",
                    errors.goalAmount,
                  )}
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
              {t(
                suggestedGoal && goalAmount === suggestedGoal
                  ? "form.emergencyGoalHint"
                  : "form.goalHint",
              )}
            </p>
          </div>
        )}

        {canYield && (
          <fieldset className="flex flex-col gap-3.5">
            <legend className="mb-1.5 font-sans text-sm text-muted-foreground uppercase">
              {t("form.yields")}
            </legend>
            <SegmentedControl
              options={[
                { value: "cdi", label: t("form.yieldsCdi") },
                { value: "nothing", label: t("form.yieldsNothing") },
              ]}
              value={yields}
              onChange={setYields}
            />
            {yields === "cdi" && (
              <>
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-2 gap-3">
                    <FormField
                      id="envelope-cdi-percent"
                      label={t("form.cdiPercent")}
                      error={errors.cdiPercent}
                    >
                      <Input
                        id="envelope-cdi-percent"
                        {...fieldErrorProps(
                          "envelope-cdi-percent",
                          errors.cdiPercent,
                        )}
                        inputMode="decimal"
                        value={cdiPercent}
                        onChange={(e) => setCdiPercent(e.target.value)}
                      />
                    </FormField>
                    <FormField
                      id="envelope-available-from"
                      label={t("form.availableFrom")}
                    >
                      <Input
                        id="envelope-available-from"
                        type="date"
                        value={availableFrom}
                        onChange={(e) => setAvailableFrom(e.target.value)}
                      />
                    </FormField>
                  </div>
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("form.availableFromHint")}
                  </p>
                </div>
                <fieldset className="flex flex-col gap-1.5">
                  <legend className="mb-1.5 font-sans text-sm text-muted-foreground uppercase">
                    {t("form.investment")}
                  </legend>
                  <SegmentedControl
                    options={[
                      { value: "cdb", label: t("form.investmentCdb") },
                      { value: "lci_lca", label: t("form.investmentLci") },
                    ]}
                    value={investment}
                    onChange={setInvestment}
                  />
                  <p className="font-sans text-xs text-muted-foreground">
                    {t(
                      investment === "cdb"
                        ? "form.investmentCdbHint"
                        : "form.investmentLciHint",
                    )}
                  </p>
                </fieldset>
              </>
            )}
            {envelope && (
              <p className="font-sans text-xs text-muted-foreground">
                {t("form.yieldFromToday")}
              </p>
            )}
          </fieldset>
        )}
      </div>

      {submitError && (
        <p role="alert" className="text-xs text-destructive">
          {t(`errors.${submitError}`)}
        </p>
      )}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {envelope ? tc("save") : t(invite ? "form.join" : "form.create")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

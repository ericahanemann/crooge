"use client";

import { Check, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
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
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useAuth } from "@/features/auth/auth-provider";
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { payCreditCardBillAction } from "@/features/credit-cards/actions";
import { useShareForm } from "@/features/shared-expenses/use-share-form";
import { createTransactionAction } from "@/features/transactions/actions";
import {
  type ExpenseFormErrors,
  ExpenseFormFields,
  type Frequency,
  type Timing,
} from "@/features/transactions/expense-form-fields";
import { useTransactionError } from "@/features/transactions/use-transaction-error";
import { attempt } from "@/lib/attempt";
import { todayISO } from "@/lib/format";
import { MAX_INSTALLMENTS } from "@/lib/limits";
import { cn, parseAmountInput } from "@/lib/utils";

type Mode = "expense" | "pay";

/**
 * @prop cardId - the card this expense/payment applies to
 * @prop billMonth - the bill's `month` key to pay in "pay" mode (always the current bill at both call sites)
 * @prop defaultMode - initial `SegmentedControl` value; user can still switch modes after opening
 * @prop compact - auto-width trigger (used inline in `BillChartCard`'s header, where it loses its icon on a phone so the month fits next to it) vs. the default full-width card cta
 * @prop triggerLabel - overrides the default trigger text (both call sites pass `t("addTransaction")`)
 */
interface AddCardExpenseDialogProps {
  cardId: string;
  billMonth: string;
  defaultMode?: Mode;
  compact?: boolean;
  triggerLabel?: string;
}

/** combined "add card expense" / "pay bill" dialog */
export function AddCardExpenseDialog({
  cardId,
  billMonth,
  defaultMode = "expense",
  compact = false,
  triggerLabel,
}: AddCardExpenseDialogProps) {
  const t = useTranslations("creditCards");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        className={cn(
          "rounded-lg bg-muted text-foreground border border-border font-karantina text-2xl tracking-wide uppercase hover:brightness-125 transition-[filter] cursor-pointer",
          compact ? "px-4 sm:px-5 py-2" : "w-full py-3",
        )}
      >
        <span className="flex items-center justify-center gap-2">
          <Plus
            size={16}
            strokeWidth={1.5}
            className={cn(compact && "max-sm:hidden")}
          />
          {triggerLabel ?? t("add")}
        </span>
      </DialogTrigger>
      <DialogContent>
        <CardExpenseForm
          cardId={cardId}
          billMonth={billMonth}
          defaultMode={defaultMode}
          onClose={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Mounted only while the dialog is open, which is what resets it.
 *
 * `mode` toggles which fields render: "expense" shows the same
 * description/timing/amount/date/category fields as the monthly page's
 * "+ ADD EXPENSE" dialog (via the shared `ExpenseFormFields`) — payment
 * method is fixed to credit (this card) rather than shown as a choice, since
 * there's nothing to pick; "pay" only needs amount + date.
 */
function CardExpenseForm({
  cardId,
  billMonth,
  defaultMode,
  onClose,
}: {
  cardId: string;
  billMonth: string;
  defaultMode: Mode;
  onClose: () => void;
}) {
  const t = useTranslations("creditCards");
  const tc = useTranslations("dialogs.common");
  const te = useTranslations("dialogs.expense");
  const router = useRouter();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";

  const [mode, setMode] = useState<Mode>(defaultMode);
  const [timing, setTiming] = useState<Timing>("one_time");
  const [frequency, setFrequency] = useState<Frequency>("monthly");

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [installmentCount, setInstallmentCount] = useState("2");
  const [date, setDate] = useState(todayISO);
  const category = useCategoryPicker("expense");

  const parsedAmount = parseAmountInput(amount);
  const parsedInstallments = Number(installmentCount);
  const perInstallment =
    mode === "expense" &&
    timing === "installments" &&
    parsedAmount > 0 &&
    parsedInstallments >= 1 &&
    Number.isFinite(parsedAmount / parsedInstallments)
      ? parsedAmount / parsedInstallments
      : null;
  const shareForm = useShareForm({ total: parsedAmount });
  const canShare = mode === "expense" && timing !== "recurring";

  const [errors, setErrors] = useState<ExpenseFormErrors>({});
  const [keepAdding, setKeepAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const errorMessage = useTransactionError();
  const descriptionRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!justAdded) return;
    const timeout = setTimeout(() => setJustAdded(false), 1500);
    return () => clearTimeout(timeout);
  }, [justAdded]);

  function validate(): boolean {
    const next: ExpenseFormErrors = {};
    if (mode === "expense") {
      if (!description.trim()) next.description = tc("errorRequired");
      if (
        timing === "installments" &&
        (!Number.isInteger(parsedInstallments) || parsedInstallments < 2)
      ) {
        next.installments = te("errorMinInstallments");
      } else if (
        timing === "installments" &&
        parsedInstallments > MAX_INSTALLMENTS
      ) {
        next.installments = te("errorMaxInstallments", {
          max: MAX_INSTALLMENTS,
        });
      }
      if (!category.value) next.category = tc("errorRequired");
    }
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0)
      next.amount = tc("errorPositive");
    if (!date) next.date = tc("errorRequired");
    setErrors(next);
    // Not `&&`: every problem should show at once.
    const sharesValid = !canShare || shareForm.validate();
    return Object.keys(next).length === 0 && sharesValid;
  }

  /** Submits whichever mode is showing. Resolves to the error to show, or `null`. */
  async function submit(): Promise<string | null> {
    if (mode === "pay") {
      const result = await payCreditCardBillAction(
        cardId,
        billMonth,
        parsedAmount,
      );
      return result.ok ? null : tc("errorGeneric");
    }
    const result = await createTransactionAction({
      type: "expense",
      description,
      category: category.value ?? "",
      amount: parsedAmount,
      date,
      paymentMethod: "credit",
      creditCardId: cardId,
      timing,
      installments: timing === "installments" ? parsedInstallments : undefined,
      frequency: timing === "recurring" ? frequency : undefined,
      shares:
        canShare && shareForm.values.length > 0 ? shareForm.values : undefined,
    });
    return result.ok ? null : errorMessage(result.code);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validate()) return;

    startSubmitting(async () => {
      setSubmitError(null);
      const failure = await attempt(submit(), tc("errorGeneric"));
      if (failure) {
        setSubmitError(failure);
        return;
      }

      router.refresh();
      if (mode === "pay" || !keepAdding) {
        onClose();
        return;
      }
      setDescription("");
      setAmount("");
      setInstallmentCount("2");
      setErrors({});
      shareForm.startNext();
      setJustAdded(true);
      descriptionRef.current?.focus();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <DialogTitle>
        {t(mode === "expense" ? "dialogExpenseTitle" : "payStatement")}
      </DialogTitle>

      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          { value: "expense", label: t("modeExpense") },
          { value: "pay", label: t("modePay") },
        ]}
      />

      {mode === "expense" ? (
        <ExpenseFormFields
          idPrefix="card-expense"
          showPaymentMethod={false}
          paymentMethod="credit"
          onPaymentMethodChange={() => {}}
          timing={timing}
          onTimingChange={setTiming}
          frequency={frequency}
          onFrequencyChange={setFrequency}
          description={description}
          onDescriptionChange={setDescription}
          descriptionRef={descriptionRef}
          amount={amount}
          onAmountChange={setAmount}
          installmentCount={installmentCount}
          onInstallmentCountChange={setInstallmentCount}
          perInstallment={perInstallment}
          currency={currency}
          date={date}
          onDateChange={setDate}
          category={category}
          shareForm={shareForm}
          errors={errors}
        />
      ) : (
        <div className="flex flex-col gap-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="card-pay-amount"
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {tc("amount")}
              </label>
              <MoneyInput
                id="card-pay-amount"
                {...fieldErrorProps("card-pay-amount", errors.amount)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                currency={currency}
              />
              <FieldError fieldId="card-pay-amount" error={errors.amount} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="card-pay-date"
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {tc("date")}
              </label>
              <Input
                id="card-pay-date"
                {...fieldErrorProps("card-pay-date", errors.date)}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <FieldError fieldId="card-pay-date" error={errors.date} />
            </div>
          </div>
        </div>
      )}

      {justAdded && (
        <p className="flex items-center gap-1.5 font-sans text-sm text-highlight">
          <Check size={14} />
          {tc("added")}
        </p>
      )}

      {submitError && <p className="text-xs text-destructive">{submitError}</p>}

      {mode === "expense" && (
        // biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders a native input under the hood
        <label className="flex items-center gap-2 font-sans text-sm text-muted-foreground cursor-pointer">
          <Checkbox checked={keepAdding} onCheckedChange={setKeepAdding} />
          {tc("keepAdding")}
        </label>
      )}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {tc("add")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

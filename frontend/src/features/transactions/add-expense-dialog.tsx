"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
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
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { useShareForm } from "@/features/shared-expenses/use-share-form";
import { attempt } from "@/lib/attempt";
import { todayISO } from "@/lib/format";
import { MAX_INSTALLMENTS } from "@/lib/limits";
import { parseAmountInput } from "@/lib/utils";
import {
  type CreateTransactionInput,
  createTransactionAction,
} from "./actions";
import type {
  ExpenseFormErrors,
  Frequency,
  PaymentMethod,
  Timing,
} from "./expense-form-fields";
import { ExpenseFormFields } from "./expense-form-fields";
import { FAILED_REQUEST, useTransactionError } from "./use-transaction-error";

/** "+ ADD EXPENSE" dialog triggered from `SpendingCard` */
export function AddExpenseDialog() {
  const t = useTranslations("monthly");
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="w-full py-3 rounded-lg bg-muted text-foreground border border-border font-karantina text-2xl tracking-wide uppercase hover:brightness-125 transition-[filter] cursor-pointer">
        {t("addExpense")}
      </DialogTrigger>
      <ExpenseDialogContent onClose={() => setOpen(false)} />
    </Dialog>
  );
}

/** The same dialog without a button of its own, for `useLazyDialog`. */
export function ExpenseDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <ExpenseDialogContent onClose={() => onOpenChange(false)} />
    </Dialog>
  );
}

function ExpenseDialogContent({ onClose }: { onClose: () => void }) {
  const t = useTranslations("dialogs.expense");
  return (
    <DialogContent>
      <DialogTitle>{t("title")}</DialogTitle>
      <AddExpenseForm onClose={onClose} />
    </DialogContent>
  );
}

/**
 * Mounted only while the dialog is open, which is what resets it.
 *
 * @state paymentMethod - debit/pix vs credit.
 * @state timing - which field set renders (one-time / installments /
 *   recurring); see `ExpenseFormFields`.
 * @state frequency - monthly/annual, only relevant (and only rendered) when `timing === "recurring"`.
 * @state installmentCount - only used/validated when `timing === "installments"`; must be an integer ≥ 2.
 * @state keepAdding/errors/justAdded - same as `AddIncomeDialog`.
 */
function AddExpenseForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const router = useRouter();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";

  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("debit_pix");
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
    timing === "installments" &&
    parsedAmount > 0 &&
    parsedInstallments >= 1 &&
    Number.isFinite(parsedAmount / parsedInstallments)
      ? parsedAmount / parsedInstallments
      : null;
  const shareForm = useShareForm({ total: parsedAmount });
  const canShare = timing !== "recurring";

  const [keepAdding, setKeepAdding] = useState(false);
  const [errors, setErrors] = useState<ExpenseFormErrors>({});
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
    const nextErrors: ExpenseFormErrors = {};
    if (!description.trim())
      nextErrors.description = t("dialogs.common.errorRequired");
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = t("dialogs.common.errorPositive");
    }
    if (
      timing === "installments" &&
      (!Number.isInteger(parsedInstallments) || parsedInstallments < 2)
    ) {
      nextErrors.installments = t("dialogs.expense.errorMinInstallments");
    } else if (
      timing === "installments" &&
      parsedInstallments > MAX_INSTALLMENTS
    ) {
      nextErrors.installments = t("dialogs.expense.errorMaxInstallments", {
        max: MAX_INSTALLMENTS,
      });
    }
    if (!date) nextErrors.date = t("dialogs.common.errorRequired");
    if (!category.value)
      nextErrors.category = t("dialogs.common.errorRequired");
    setErrors(nextErrors);
    // Not `&&`: every problem should show at once.
    const sharesValid = !canShare || shareForm.validate();
    return Object.keys(nextErrors).length === 0 && sharesValid;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validate() || !category.value) return;
    const input: CreateTransactionInput = {
      type: "expense",
      description,
      amount: parsedAmount,
      date,
      category: category.value,
      paymentMethod,
      timing,
      installments: timing === "installments" ? parsedInstallments : undefined,
      frequency: timing === "recurring" ? frequency : undefined,
      shares:
        canShare && shareForm.values.length > 0 ? shareForm.values : undefined,
    };

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(
        createTransactionAction(input),
        FAILED_REQUEST,
      );
      if (!result.ok) {
        setSubmitError(errorMessage(result.code));
        return;
      }

      router.refresh();
      if (!keepAdding) {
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
      <ExpenseFormFields
        idPrefix="expense"
        paymentMethod={paymentMethod}
        onPaymentMethodChange={setPaymentMethod}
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

      {justAdded && (
        <p className="flex items-center gap-1.5 font-sans text-sm text-highlight">
          <Check size={14} />
          {t("dialogs.common.added")}
        </p>
      )}

      {submitError && <p className="text-xs text-destructive">{submitError}</p>}

      {/* biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders a native input under the hood */}
      <label className="flex items-center gap-2 font-sans text-sm text-muted-foreground cursor-pointer">
        <Checkbox checked={keepAdding} onCheckedChange={setKeepAdding} />
        {t("dialogs.common.keepAdding")}
      </label>

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {t("dialogs.common.cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {t("dialogs.common.add")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

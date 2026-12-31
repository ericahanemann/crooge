"use client";

import { Check } from "lucide-react";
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
import { useAuth } from "@/features/auth/auth-provider";
import { CategorySelect } from "@/features/categories/category-select";
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { attempt } from "@/lib/attempt";
import { todayISO } from "@/lib/format";
import { MAX_DESCRIPTION_LENGTH } from "@/lib/limits";
import { parseAmountInput } from "@/lib/utils";
import { createTransactionAction } from "./actions";
import { FAILED_REQUEST, useTransactionError } from "./use-transaction-error";

interface FormErrors {
  description?: string;
  amount?: string;
  date?: string;
  category?: string;
}

/** "+ ADD INCOME" dialog triggered from `BalanceCard` */
export function AddIncomeDialog() {
  const t = useTranslations();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer">
        {t("monthly.addIncome")}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{t("dialogs.income.title")}</DialogTitle>
        <AddIncomeForm onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

/**
 * Mounted only while the dialog is open, which is what resets it.
 *
 * @state keepAdding - "keep adding" checkbox
 * @state errors - per-field validation messages, recomputed on submit by `validate()`.
 * @state justAdded - drives the brief "added" acknowledgment shown after a keep-adding submit; auto-clears after 1.5s
 */
function AddIncomeForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(todayISO);
  const category = useCategoryPicker("income");

  const [keepAdding, setKeepAdding] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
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
    const nextErrors: FormErrors = {};
    if (!description.trim())
      nextErrors.description = t("dialogs.common.errorRequired");
    const parsedAmount = parseAmountInput(amount);
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      nextErrors.amount = t("dialogs.common.errorPositive");
    }
    if (!date) nextErrors.date = t("dialogs.common.errorRequired");
    if (!category.value)
      nextErrors.category = t("dialogs.common.errorRequired");
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  /**
   * With `keepAdding`, clears only the name and amount and goes back to the
   * name: consecutive entries tend to share the date and category.
   */
  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!validate() || !category.value) return;
    const input = {
      type: "income" as const,
      description,
      amount: parseAmountInput(amount),
      date,
      category: category.value,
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
      setErrors({});
      setJustAdded(true);
      descriptionRef.current?.focus();
    });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="income-description"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {t("dialogs.common.description")}
          </label>
          <Input
            id="income-description"
            {...fieldErrorProps("income-description", errors.description)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            ref={descriptionRef}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t("dialogs.common.descriptionPlaceholder")}
          />
          <FieldError fieldId="income-description" error={errors.description} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="income-amount"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {t("dialogs.common.amount")}
            </label>
            <MoneyInput
              id="income-amount"
              {...fieldErrorProps("income-amount", errors.amount)}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              currency={currency}
            />
            <FieldError fieldId="income-amount" error={errors.amount} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="income-date"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {t("dialogs.common.date")}
            </label>
            <Input
              id="income-date"
              {...fieldErrorProps("income-date", errors.date)}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <FieldError fieldId="income-date" error={errors.date} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="income-category"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {t("dialogs.common.category")}
          </label>
          <CategorySelect
            id="income-category"
            {...fieldErrorProps("income-category", errors.category)}
            {...category}
          />
          <FieldError fieldId="income-category" error={errors.category} />
        </div>
      </div>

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

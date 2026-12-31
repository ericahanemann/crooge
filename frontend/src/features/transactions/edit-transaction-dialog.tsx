"use client";

import { CreditCard, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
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
import { Input } from "@/components/ui/input";
import { useAuth } from "@/features/auth/auth-provider";
import { CategorySelect } from "@/features/categories/category-select";
import { useCategoryPicker } from "@/features/categories/use-category-picker";
import { ShareFields } from "@/features/shared-expenses/share-fields";
import { useShareForm } from "@/features/shared-expenses/use-share-form";
import { attempt } from "@/lib/attempt";
import { MAX_DESCRIPTION_LENGTH } from "@/lib/limits";
import type {
  ExpenseShare,
  TransactionPaymentMethod,
  TransactionTiming,
} from "@/lib/types";
import { cn, parseAmountInput } from "@/lib/utils";
import {
  type UpdateTransactionInput,
  updateTransactionAction,
} from "./actions";
import { FAILED_REQUEST, useTransactionError } from "./use-transaction-error";

export interface EditableTransaction {
  id: string;
  description: string;
  /** Unsigned — the row's actual sign is implied by `isIncome`, same convention as the create dialogs. */
  amount: number;
  date: string;
  category: string;
  isIncome: boolean;
  timing: TransactionTiming;
  paymentMethod?: TransactionPaymentMethod;
  /** Only present when paymentMethod is "credit" — the card this row is already on. */
  creditCardId?: string;
  shares?: ExpenseShare[];
}

interface FormErrors {
  description?: string;
  amount?: string;
  date?: string;
  category?: string;
}

/**
 * @prop transaction - the row being edited, `null` before any was. Keep
 *   passing it after closing: the form stays on screen while the dialog's
 *   close animation plays.
 * @prop fixedCreditCardId - when set (the credit-card page's own
 *   transaction list), the payment-method toggle is hidden entirely — every
 *   transaction there is implicitly credit, on this card, same as that
 *   page's own add-expense dialog
 *
 * Fields shown depend on `transaction.timing`: a one-time row (income or
 * expense) gets every field below; an installment/recurring occurrence only
 * gets description/category — see `updateTransactionBodySchema` on the
 * backend for why the rest is locked once a series exists. Expenses other
 * than recurring ones also get `ShareFields`.
 */
interface EditTransactionDialogProps {
  transaction: EditableTransaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fixedCreditCardId?: string;
}

export function EditTransactionDialog({
  transaction,
  open,
  onOpenChange,
  fixedCreditCardId,
}: EditTransactionDialogProps) {
  const t = useTranslations("dialogs.editTransaction");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{t("title")}</DialogTitle>
        {transaction && (
          <EditTransactionForm
            key={transaction.id}
            transaction={transaction}
            fixedCreditCardId={fixedCreditCardId}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, so every field simply starts from `transaction`. */
function EditTransactionForm({
  transaction,
  fixedCreditCardId,
  onClose,
}: {
  transaction: EditableTransaction;
  fixedCreditCardId?: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();

  const isExpense = !transaction.isIncome;
  const isSeries = transaction.timing !== "oneTime";
  const isInstallment = transaction.timing === "installment";
  const canShare = isExpense && transaction.timing !== "recurring";

  const [description, setDescription] = useState(transaction.description);
  const [amount, setAmount] = useState(String(transaction.amount));
  const [date, setDate] = useState(transaction.date);
  const category = useCategoryPicker(
    isExpense ? "expense" : "income",
    transaction.category,
  );
  const [paymentMethod, setPaymentMethod] = useState<TransactionPaymentMethod>(
    transaction.paymentMethod ?? "debit_pix",
  );
  const shareForm = useShareForm({
    total: parseAmountInput(amount),
    initialShares: transaction.shares,
    slackPerShare: isInstallment ? 1 : 0,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, startSubmitting] = useTransition();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const errorMessage = useTransactionError();

  function validate(): boolean {
    const nextErrors: FormErrors = {};
    if (!description.trim())
      nextErrors.description = t("dialogs.common.errorRequired");
    if (!isSeries) {
      const parsedAmount = parseAmountInput(amount);
      if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
        nextErrors.amount = t("dialogs.common.errorPositive");
      }
      if (!date) nextErrors.date = t("dialogs.common.errorRequired");
    }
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

    const input: UpdateTransactionInput = {
      description,
      category: category.value,
    };
    if (!isSeries) {
      input.amount = parseAmountInput(amount);
      input.date = date;
      if (isExpense) {
        input.paymentMethod = paymentMethod;
        if (paymentMethod === "credit") {
          // Preserve whichever card this row is already on when the method
          // isn't changing — otherwise omit it and let
          // `updateTransactionAction` resolve a fresh switch-to-credit onto
          // the caller's first card, same as `AddExpenseDialog`'s create flow.
          input.creditCardId = fixedCreditCardId ?? transaction.creditCardId;
        }
      }
    }
    if (canShare && shareForm.changed) input.shares = shareForm.values;

    startSubmitting(async () => {
      setSubmitError(null);
      const result = await attempt(
        updateTransactionAction(transaction.id, input),
        FAILED_REQUEST,
      );
      if (!result.ok) {
        setSubmitError(errorMessage(result.code));
        return;
      }
      router.refresh();
      onClose();
    });
  }

  const paymentMethods = [
    {
      value: "debit_pix" as const,
      icon: Wallet,
      label: t("dialogs.expense.paymentDebitPix"),
    },
    {
      value: "credit" as const,
      icon: CreditCard,
      label: t("dialogs.expense.paymentCredit"),
    },
  ];

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <div className="flex flex-col gap-3.5">
        {isSeries && (
          <p className="font-sans text-xs text-muted-foreground">
            {/* The usual notice says nothing else can be edited, which the sharing fields below would contradict. */}
            {canShare
              ? t("dialogs.editTransaction.installmentNotice")
              : t("dialogs.editTransaction.seriesNotice")}
          </p>
        )}

        {!isSeries && isExpense && !fixedCreditCardId && (
          <div className="grid grid-cols-2 gap-3">
            {paymentMethods.map((method) => {
              const active = paymentMethod === method.value;
              const Icon = method.icon;
              return (
                <button
                  key={method.value}
                  type="button"
                  onClick={() => setPaymentMethod(method.value)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-left transition-colors",
                    active
                      ? "border-highlight bg-highlight/10"
                      : "border-border hover:border-foreground/30",
                  )}
                >
                  <Icon
                    size={18}
                    strokeWidth={1.5}
                    className={
                      active ? "text-highlight" : "text-muted-foreground"
                    }
                  />
                  <span
                    className={cn(
                      "font-karantina text-2xl tracking-wide uppercase",
                      active ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {method.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="edit-tx-description"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {t("dialogs.common.description")}
          </label>
          <Input
            id="edit-tx-description"
            {...fieldErrorProps("edit-tx-description", errors.description)}
            maxLength={MAX_DESCRIPTION_LENGTH}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <FieldError
            fieldId="edit-tx-description"
            error={errors.description}
          />
        </div>

        {!isSeries && (
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-tx-amount"
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {t("dialogs.common.amount")}
              </label>
              <MoneyInput
                id="edit-tx-amount"
                {...fieldErrorProps("edit-tx-amount", errors.amount)}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                currency={currency}
              />
              <FieldError fieldId="edit-tx-amount" error={errors.amount} />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="edit-tx-date"
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {t("dialogs.common.date")}
              </label>
              <Input
                id="edit-tx-date"
                {...fieldErrorProps("edit-tx-date", errors.date)}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
              <FieldError fieldId="edit-tx-date" error={errors.date} />
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="edit-tx-category"
            className="font-sans text-sm text-muted-foreground uppercase"
          >
            {t("dialogs.common.category")}
          </label>
          <CategorySelect
            id="edit-tx-category"
            {...fieldErrorProps("edit-tx-category", errors.category)}
            {...category}
          />
          <FieldError fieldId="edit-tx-category" error={errors.category} />
        </div>

        {canShare && (
          <ShareFields
            form={shareForm}
            currency={currency}
            note={
              isInstallment
                ? t("sharedExpenses.form.installmentNote")
                : undefined
            }
          />
        )}
      </div>

      {submitError && <p className="text-xs text-destructive">{submitError}</p>}

      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {t("dialogs.common.cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton type="submit" disabled={submitting}>
          {t("dialogs.common.save")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

"use client";

import { CreditCard, Wallet } from "lucide-react";
import { useTranslations } from "next-intl";
import type { RefObject } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { MoneyInput } from "@/components/money-input";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { CategorySelect } from "@/features/categories/category-select";
import type { useCategoryPicker } from "@/features/categories/use-category-picker";
import { ShareFields } from "@/features/shared-expenses/share-fields";
import type { ShareForm } from "@/features/shared-expenses/use-share-form";
import { fmtCurrency } from "@/lib/format";
import { MAX_DESCRIPTION_LENGTH, MAX_INSTALLMENTS } from "@/lib/limits";
import { cn } from "@/lib/utils";

export type PaymentMethod = "debit_pix" | "credit";
export type Timing = "one_time" | "installments" | "recurring";
export type Frequency = "monthly" | "annual";

export interface ExpenseFormErrors {
  description?: string;
  amount?: string;
  installments?: string;
  date?: string;
  category?: string;
}

interface ExpenseFormFieldsProps {
  /** Prefix for every field's `id` — keeps two instances of this component on the same page (e.g. two `AddCardExpenseDialog`s) from colliding if both ever render at once. */
  idPrefix: string;
  /** Hides the debit/pix-vs-credit picker when the caller already knows the payment method (e.g. always credit on the credit card page) and fixes `paymentMethod` accordingly. */
  showPaymentMethod?: boolean;
  paymentMethod: PaymentMethod;
  onPaymentMethodChange: (value: PaymentMethod) => void;
  timing: Timing;
  onTimingChange: (value: Timing) => void;
  frequency: Frequency;
  onFrequencyChange: (value: Frequency) => void;
  description: string;
  onDescriptionChange: (value: string) => void;
  descriptionRef?: RefObject<HTMLInputElement | null>;
  amount: string;
  onAmountChange: (value: string) => void;
  installmentCount: string;
  onInstallmentCountChange: (value: string) => void;
  perInstallment: number | null;
  currency: string;
  date: string;
  onDateChange: (value: string) => void;
  category: ReturnType<typeof useCategoryPicker>;
  /** "Share with friends", hidden for recurring expenses: they can't be shared. */
  shareForm: ShareForm;
  errors: ExpenseFormErrors;
}

/**
 * Timing-dependent field set (description/amount/date/category, plus the
 * installments/recurring-only fields) shared by `AddExpenseDialog` (monthly
 * page) and `AddCardExpenseDialog` (credit card page) — pulled out so the
 * two can't drift out of sync the way they did before (the credit card
 * dialog had no timing choice at all; fixing the installments field order
 * here fixes it in both places at once).
 */
export function ExpenseFormFields({
  idPrefix,
  showPaymentMethod = true,
  paymentMethod,
  onPaymentMethodChange,
  timing,
  onTimingChange,
  frequency,
  onFrequencyChange,
  description,
  onDescriptionChange,
  descriptionRef,
  amount,
  onAmountChange,
  installmentCount,
  onInstallmentCountChange,
  perInstallment,
  currency,
  date,
  onDateChange,
  category,
  shareForm,
  errors,
}: ExpenseFormFieldsProps) {
  const t = useTranslations();

  const descriptionField = (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`${idPrefix}-description`}
        className="font-sans text-sm text-muted-foreground uppercase"
      >
        {t("dialogs.common.description")}
      </label>
      <Input
        id={`${idPrefix}-description`}
        {...fieldErrorProps(`${idPrefix}-description`, errors.description)}
        maxLength={MAX_DESCRIPTION_LENGTH}
        ref={descriptionRef}
        value={description}
        onChange={(e) => onDescriptionChange(e.target.value)}
        placeholder={t("dialogs.common.descriptionPlaceholder")}
      />
      <FieldError
        fieldId={`${idPrefix}-description`}
        error={errors.description}
      />
    </div>
  );

  const amountField = (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`${idPrefix}-amount`}
        className="font-sans text-sm text-muted-foreground uppercase"
      >
        {t("dialogs.common.amount")}
      </label>
      <MoneyInput
        id={`${idPrefix}-amount`}
        {...fieldErrorProps(`${idPrefix}-amount`, errors.amount)}
        value={amount}
        onChange={(e) => onAmountChange(e.target.value)}
        currency={currency}
      />
      <FieldError fieldId={`${idPrefix}-amount`} error={errors.amount} />
    </div>
  );

  const dateField = (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`${idPrefix}-date`}
        className="font-sans text-sm text-muted-foreground uppercase"
      >
        {t("dialogs.common.date")}
      </label>
      <Input
        id={`${idPrefix}-date`}
        {...fieldErrorProps(`${idPrefix}-date`, errors.date)}
        type="date"
        value={date}
        onChange={(e) => onDateChange(e.target.value)}
      />
      <FieldError fieldId={`${idPrefix}-date`} error={errors.date} />
    </div>
  );

  const categoryField = (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`${idPrefix}-category`}
        className="font-sans text-sm text-muted-foreground uppercase"
      >
        {t("dialogs.common.category")}
      </label>
      <CategorySelect
        id={`${idPrefix}-category`}
        {...fieldErrorProps(`${idPrefix}-category`, errors.category)}
        {...category}
      />
      <FieldError fieldId={`${idPrefix}-category`} error={errors.category} />
    </div>
  );

  const paymentMethods = [
    {
      value: "debit_pix" as const,
      icon: Wallet,
      label: t("dialogs.expense.paymentDebitPix"),
      description: t("dialogs.expense.paymentDebitPixDescription"),
    },
    {
      value: "credit" as const,
      icon: CreditCard,
      label: t("dialogs.expense.paymentCredit"),
      description: t("dialogs.expense.paymentCreditDescription"),
    },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      {showPaymentMethod && (
        <div className="grid grid-cols-2 gap-3">
          {paymentMethods.map((method) => {
            const active = paymentMethod === method.value;
            const Icon = method.icon;
            return (
              <button
                key={method.value}
                type="button"
                onClick={() => onPaymentMethodChange(method.value)}
                className={cn(
                  "flex cursor-pointer flex-col items-start gap-1.5 rounded-lg border p-3 text-left transition-colors",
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
                <span className="font-sans text-xs text-muted-foreground">
                  {method.description}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <SegmentedControl
        value={timing}
        onChange={onTimingChange}
        options={[
          { value: "one_time", label: t("dialogs.expense.timingOneTime") },
          {
            value: "installments",
            label: t("dialogs.expense.timingInstallments"),
          },
          {
            value: "recurring",
            label: t("dialogs.expense.timingRecurring"),
          },
        ]}
      />

      {timing === "one_time" && (
        <>
          {descriptionField}
          <div className="grid grid-cols-2 gap-3">
            {amountField}
            {dateField}
          </div>
          {categoryField}
        </>
      )}

      {timing === "installments" && (
        <>
          {descriptionField}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${idPrefix}-total-amount`}
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {t("dialogs.expense.totalAmount")}
              </label>
              <MoneyInput
                id={`${idPrefix}-total-amount`}
                {...fieldErrorProps(`${idPrefix}-total-amount`, errors.amount)}
                value={amount}
                onChange={(e) => onAmountChange(e.target.value)}
                currency={currency}
              />
              <FieldError
                fieldId={`${idPrefix}-total-amount`}
                error={errors.amount}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor={`${idPrefix}-installments`}
                className="font-sans text-sm text-muted-foreground uppercase"
              >
                {t("dialogs.expense.installments")}
              </label>
              <Input
                id={`${idPrefix}-installments`}
                {...fieldErrorProps(
                  `${idPrefix}-installments`,
                  errors.installments,
                )}
                type="number"
                min={2}
                max={MAX_INSTALLMENTS}
                value={installmentCount}
                onChange={(e) => onInstallmentCountChange(e.target.value)}
              />
              <FieldError
                fieldId={`${idPrefix}-installments`}
                error={errors.installments}
              />
            </div>
          </div>

          {perInstallment !== null && (
            <p className="-mt-2 font-sans text-sm text-muted-foreground">
              ≈ {fmtCurrency(perInstallment, currency)}{" "}
              {t("dialogs.expense.perMonth")}
            </p>
          )}

          {/* Stacked on a phone: half the dialog is too narrow for a category's
          name, and for the icon grid that replaces the select when adding one. */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-3">
            {dateField}
            {categoryField}
          </div>
        </>
      )}

      {timing === "recurring" && (
        <>
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${idPrefix}-frequency`}
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {t("dialogs.expense.frequency")}
            </label>
            <Select
              value={frequency}
              onValueChange={(v) => onFrequencyChange(v as Frequency)}
            >
              <SelectTrigger id={`${idPrefix}-frequency`}>
                <span className="font-karantina text-2xl tracking-wide uppercase">
                  {frequency === "monthly"
                    ? t("dialogs.expense.frequencyMonthly")
                    : t("dialogs.expense.frequencyAnnual")}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">
                  <span className="font-karantina text-2xl tracking-wide uppercase">
                    {t("dialogs.expense.frequencyMonthly")}
                  </span>
                </SelectItem>
                <SelectItem value="annual">
                  <span className="font-karantina text-2xl tracking-wide uppercase">
                    {t("dialogs.expense.frequencyAnnual")}
                  </span>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          {descriptionField}
          <div className="grid grid-cols-2 gap-3">
            {amountField}
            {dateField}
          </div>
          {categoryField}
          {/* Otherwise friends already picked would vanish without a word. */}
          {shareForm.values.length > 0 && (
            <p className="font-sans text-xs text-muted-foreground">
              {t("sharedExpenses.form.recurringNote")}
            </p>
          )}
        </>
      )}

      {timing !== "recurring" && (
        <ShareFields form={shareForm} currency={currency} />
      )}
    </div>
  );
}

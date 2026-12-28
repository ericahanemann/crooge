import { resolveCategory } from "@/features/categories/categories";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type { Category, Transaction } from "@/lib/types";
import type {
  ResolvedTransactionGroup,
  ResolvedTransactionItem,
} from "./transaction-row-list";

/**
 * Already-translated strings the mapping needs. Taken as plain values and
 * small formatters rather than next-intl's `t`, so this stays a pure
 * function (unit-testable without a translation setup) and the callers
 * decide which namespaces the strings come from.
 */
export interface TransactionLabels {
  unknownCategory: string;
  creditCardBillCategory: string;
  sharedExpenseRepaymentCategory: string;
  envelopeCategory: string;
  /** Badge of the income or expense that paying a shared expense created. */
  shared: string;
  /** Title of an envelope's deposit and withdrawal, and the badge of both. */
  saved: string;
  fromSavings: string;
  savings: string;
  /** Accessible name of the marker on an expense the user shared. */
  sharedWith: (names: string) => string;
  recurring: string;
  oneTime: string;
  installment: (current: number, total: number) => string;
  /** A bill row stores just the card's name — see `materialize-bill-transaction.ts`. */
  billDescription: (card: string) => string;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>,
) => string;

/** Builds `TransactionLabels` from the `monthly` and `dialogs.common` translators both lists already load. */
export function transactionLabels(
  tMonthly: Translate,
  tCommon: Translate,
): TransactionLabels {
  return {
    unknownCategory: tCommon("unknownCategory"),
    creditCardBillCategory: tCommon("creditCardBillCategory"),
    sharedExpenseRepaymentCategory: tCommon("sharedExpenseRepaymentCategory"),
    envelopeCategory: tCommon("envelopeCategory"),
    shared: tMonthly("badgeShared"),
    saved: tMonthly("rowSaved"),
    fromSavings: tMonthly("rowFromSavings"),
    savings: tMonthly("badgeSavings"),
    sharedWith: (names) => tMonthly("sharedWith", { names }),
    recurring: tMonthly("badgeRecurring"),
    oneTime: tMonthly("badgeOneTime"),
    installment: (current, total) =>
      tMonthly("badgeInstallment", { current, total }),
    billDescription: (card) => tMonthly("billDescription", { card }),
  };
}

/**
 * Turns backend transactions into the pre-formatted, date-grouped rows
 * `TransactionRowList` renders: category label/icon, signed currency
 * string, badge, and a localized date heading per group, newest date
 * first. Shared by the monthly list (`monthly/transactions-list.tsx`) and
 * the credit card list (`credit-card/credit-card-transactions-list.tsx`):
 * they fetch different slices of data, but a row looks the same in both.
 */
export function resolveTransactionGroups(
  transactions: Transaction[],
  options: {
    categories: Category[];
    currency: string;
    locale: string;
    labels: TransactionLabels;
  },
): ResolvedTransactionGroup[] {
  const { categories, currency, locale, labels } = options;
  const categoryLabels = {
    unknown: labels.unknownCategory,
    creditCardBill: labels.creditCardBillCategory,
    sharedExpenseRepayment: labels.sharedExpenseRepaymentCategory,
    envelope: labels.envelopeCategory,
  };

  const grouped = new Map<string, ResolvedTransactionItem[]>();

  for (const tx of transactions) {
    // Still the user's money either way, so it's shown without a sign and
    // never in the color of income.
    const isEnvelope = tx.readOnlyReason === "envelope";
    const isIncome = tx.amount > 0 && !isEnvelope;
    const resolved = resolveCategory(tx.category, categories, categoryLabels);

    const item: ResolvedTransactionItem = {
      id: tx.id,
      date: tx.date,
      category: tx.category,
      categoryLabel: isEnvelope
        ? tx.amount < 0
          ? labels.saved
          : labels.fromSavings
        : resolved.label,
      categoryIcon: resolved.icon,
      description:
        tx.readOnlyReason === "credit_card_bill"
          ? labels.billDescription(tx.description)
          : tx.description,
      amount: Math.abs(tx.amount),
      formattedAmount: `${isEnvelope ? "" : isIncome ? "+" : "-"}${fmtCurrency(tx.amount, currency)}`,
      isIncome,
      timing: tx.timing,
      paymentMethod: tx.paymentMethod,
      creditCardId: tx.creditCardId,
      readOnly: tx.readOnly,
      shares: tx.shares,
      sharedLabel: tx.shares
        ? labels.sharedWith(tx.shares.map((s) => s.friend.name).join(", "))
        : undefined,
      // Also what tells the user why the row has no edit/delete buttons.
      badge:
        tx.readOnlyReason === "shared_expense"
          ? { label: labels.shared, highlight: true }
          : isEnvelope
            ? { label: labels.savings, highlight: true }
            : tx.timing === "installment"
              ? {
                  label: labels.installment(
                    tx.installmentCurrent ?? 0,
                    tx.installmentTotal ?? 0,
                  ),
                  highlight: true,
                }
              : tx.timing === "recurring"
                ? { label: labels.recurring, highlight: false }
                : tx.timing === "oneTime"
                  ? { label: labels.oneTime, highlight: false }
                  : undefined,
    };

    const items = grouped.get(tx.date);
    if (items) items.push(item);
    else grouped.set(tx.date, [item]);
  }

  const intlLocale = toIntlLocale(locale);
  return [...grouped]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, items]) => ({
      date,
      formattedDate: parseLocalDate(date).toLocaleDateString(intlLocale, {
        weekday: "long",
        month: "long",
        day: "numeric",
      }),
      items,
    }));
}

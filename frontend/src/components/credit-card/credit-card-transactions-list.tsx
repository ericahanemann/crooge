import { getTranslations } from "next-intl/server";
import {
  type ResolvedCategoryOption,
  type ResolvedTransactionGroup,
  type ResolvedTransactionItem,
  TransactionsFilterClient,
} from "@/components/common/transactions-filter-client";
import { resolveCategory } from "@/lib/categories";
import {
  getCategories,
  getCreditCardTransactions,
  getProfile,
} from "@/lib/data";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";

interface CreditCardTransactionsListProps {
  cardId: string;
  month: string;
  locale: string;
}

/**
 * server component that fetches one card/month's transactions, resolves i18n labels and formatting, groups by date, and hands the result to `TransactionsFilterClient`
 *
 * mirrors `monthly/transactions-list.tsx`'s shape almost exactly (same grouping/badge logic) but sources from `getCreditCardTransactions(cardId, month)` instead of the whole-month account feed — kept separate since the two lists fetch from different data slices, not out of preference for duplication
 */
export async function CreditCardTransactionsList({
  cardId,
  month,
  locale,
}: CreditCardTransactionsListProps) {
  const t = await getTranslations("monthly");
  const tCommon = await getTranslations("dialogs.common");
  const [transactions, categories, profile] = await Promise.all([
    getCreditCardTransactions(cardId, month),
    getCategories(),
    getProfile(),
  ]);
  const categoryLabels = {
    unknown: tCommon("unknownCategory"),
    creditCardBill: tCommon("creditCardBillCategory"),
  };

  const grouped: Record<string, ResolvedTransactionItem[]> = {};
  const seenCategories = new Set<string>();
  const categoryOptions: ResolvedCategoryOption[] = [];

  for (const tx of transactions) {
    const isIncome = tx.amount > 0;
    const resolved = resolveCategory(tx.category, categories, categoryLabels);

    const item: ResolvedTransactionItem = {
      id: tx.id,
      date: tx.date,
      category: tx.category,
      categoryLabel: resolved.label,
      categoryIcon: resolved.icon,
      // A bill row stores just the card's name — see `materialize-bill-transaction.ts`.
      description: tx.readOnly
        ? t("billDescription", { card: tx.description })
        : tx.description,
      amount: Math.abs(tx.amount),
      formattedAmount: `${isIncome ? "+" : "-"}${fmtCurrency(tx.amount, profile.currency)}`,
      isIncome,
      timing: tx.timing,
      paymentMethod: tx.paymentMethod,
      creditCardId: tx.creditCardId,
      readOnly: tx.readOnly,
      badge:
        tx.timing === "installment"
          ? {
              label: t("badgeInstallment", {
                current: tx.installmentCurrent ?? 0,
                total: tx.installmentTotal ?? 0,
              }),
              highlight: true,
            }
          : tx.timing === "recurring"
            ? { label: t("badgeRecurring"), highlight: false }
            : tx.timing === "oneTime"
              ? { label: t("badgeOneTime"), highlight: false }
              : undefined,
    };

    if (!grouped[tx.date]) grouped[tx.date] = [];
    grouped[tx.date]!.push(item);

    if (!seenCategories.has(tx.category)) {
      seenCategories.add(tx.category);
      categoryOptions.push({ key: tx.category, label: item.categoryLabel });
    }
  }

  const groups: ResolvedTransactionGroup[] = Object.keys(grouped)
    .sort((a, b) => b.localeCompare(a))
    .map((date) => ({
      date,
      formattedDate: parseLocalDate(date).toLocaleDateString(
        toIntlLocale(locale),
        { weekday: "long", month: "long", day: "numeric" },
      ),
      items: grouped[date]!,
    }));

  return (
    <TransactionsFilterClient
      groups={groups}
      categories={categoryOptions}
      title={t("transactions")}
      searchPlaceholder={t("searchPlaceholder")}
      allCategoriesLabel={t("allCategories")}
      noResultsLabel={t("noResults")}
      emptyLabel={t("emptyTransactions")}
      fixedCreditCardId={cardId}
    />
  );
}

import { getTranslations } from "next-intl/server";
import { getProfile } from "@/features/auth/queries";
import { getCategories } from "@/features/categories/queries";
import { getCreditCardTransactions } from "@/features/credit-cards/queries";
import {
  resolveTransactionGroups,
  transactionLabels,
} from "@/features/transactions/resolve-transactions";
import {
  type ResolvedCategoryOption,
  TransactionsFilterClient,
} from "@/features/transactions/transactions-filter-client";

interface CreditCardTransactionsListProps {
  cardId: string;
  month: string;
  locale: string;
}

/**
 * server component that fetches one card/month's transactions, resolves i18n labels and formatting, groups by date, and hands the result to `TransactionsFilterClient`
 *
 * mirrors `monthly/transactions-list.tsx` but sources from `getCreditCardTransactions(cardId, month)` instead of the whole-month account feed — kept as a separate component since the two lists fetch different data slices and filter differently; the row mapping itself is shared (`resolveTransactionGroups`)
 */
export async function CreditCardTransactionsList({
  cardId,
  month,
  locale,
}: CreditCardTransactionsListProps) {
  const [t, tCommon, transactions, categories, profile] = await Promise.all([
    getTranslations("monthly"),
    getTranslations("dialogs.common"),
    getCreditCardTransactions(cardId, month),
    getCategories(),
    getProfile(),
  ]);
  const groups = resolveTransactionGroups(transactions, {
    categories,
    currency: profile.currency,
    locale,
    labels: transactionLabels(t, tCommon),
  });

  // Only categories that actually appear in this cycle, in first-seen order.
  const categoryOptions: ResolvedCategoryOption[] = [];
  const seenCategories = new Set<string>();
  for (const item of groups.flatMap((g) => g.items)) {
    if (seenCategories.has(item.category)) continue;
    seenCategories.add(item.category);
    categoryOptions.push({ key: item.category, label: item.categoryLabel });
  }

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

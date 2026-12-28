import { getLocale, getTranslations } from "next-intl/server";
import { getProfile } from "@/features/auth/queries";
import { resolveCategory } from "@/features/categories/categories";
import { getCategories } from "@/features/categories/queries";
import { DEFAULT_TRANSACTIONS_PAGE_SIZE } from "@/features/transactions/pagination";
import {
  resolveTransactionGroups,
  transactionLabels,
} from "@/features/transactions/resolve-transactions";
import type { ResolvedCategoryOption } from "@/features/transactions/transaction-row-list";
import { MonthlyTransactionsFilter } from "./monthly-transactions-filter";
import { getMonthlyTransactions } from "./queries";

interface TransactionsListProps {
  month: string;
  search?: string;
  category?: string;
  pageSize?: number;
}

/**
 * server component that fetches one page of the month's transactions
 * (search/category/pageSize all applied server-side, see `queries.ts`'s
 * `getMonthlyTransactions`), resolves i18n labels/badges/currency
 * formatting, groups them by date (newest first), and hands the
 * pre-formatted result to the client-side `MonthlyTransactionsFilter` for
 * the search box/category select/"load more" interaction
 *
 * follows the RSC streaming pattern: this component does its own data fetching
 * rather than receiving props, so the monthly page can wrap it in `<Suspense>`
 * independently of the other sections
 */
export async function TransactionsList({
  month,
  search,
  category,
  pageSize = DEFAULT_TRANSACTIONS_PAGE_SIZE,
}: TransactionsListProps) {
  const [t, tCommon, locale, page, categories, profile] = await Promise.all([
    getTranslations("monthly"),
    getTranslations("dialogs.common"),
    getLocale(),
    getMonthlyTransactions(month, { pageSize, search, category }),
    getCategories(),
    getProfile(),
  ]);
  const labels = transactionLabels(t, tCommon);
  const groups = resolveTransactionGroups(page.items, {
    categories,
    currency: profile.currency,
    locale,
    labels,
  });

  // From `page.categories` (every category used this month, ignoring the
  // active filter — not derived from `page.items`, which under pagination
  // won't always cover every category).
  const categoryOptions: ResolvedCategoryOption[] = page.categories.map(
    (categoryId) => ({
      key: categoryId,
      label: resolveCategory(categoryId, categories, {
        unknown: labels.unknownCategory,
        creditCardBill: labels.creditCardBillCategory,
        sharedExpenseRepayment: labels.sharedExpenseRepaymentCategory,
        envelope: labels.envelopeCategory,
      }).label,
    }),
  );

  return (
    <MonthlyTransactionsFilter
      groups={groups}
      categories={categoryOptions}
      total={page.total}
      pageSize={page.pageSize}
      search={search}
      category={category}
      title={t("transactions")}
      searchPlaceholder={t("searchPlaceholder")}
      allCategoriesLabel={t("allCategories")}
      noResultsLabel={t("noResults")}
      emptyLabel={t("emptyTransactions")}
      loadMoreLabel={t("loadMore")}
    />
  );
}

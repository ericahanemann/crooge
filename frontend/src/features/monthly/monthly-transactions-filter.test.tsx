import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ResolvedTransactionGroup } from "@/features/transactions/transaction-row-list";
import { render } from "../../../tests/setup/test-utils";
import { MonthlyTransactionsFilter } from "./monthly-transactions-filter";

const mockReplace = vi.fn();

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => "/en/monthly",
  useSearchParams: () => new URLSearchParams("month=2026-03"),
}));

// `TransactionRowList` pulls in the transactions and categories `actions.ts`
// (server actions) for real otherwise, which import `@/i18n/navigation`'s
// `redirect` — pulling in next-intl's navigation submodule for real, which
// this test environment can't resolve. Same mocks
// `transactions-filter-client.test.tsx` already uses for the same reason.
vi.mock("@/features/categories/actions", () => ({
  listCategoriesAction: vi.fn().mockResolvedValue([]),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

// `Link` pulls in next-intl's navigation, which Vitest can't resolve.
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));

vi.mock("@/features/friends/actions", () => ({
  listFriendsAction: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/features/transactions/actions", () => ({
  deleteTransactionAction: vi.fn(),
  updateTransactionAction: vi.fn(),
}));

const groups: ResolvedTransactionGroup[] = [
  {
    date: "2026-03-05",
    formattedDate: "MARCH 5",
    items: [
      {
        id: "t1",
        date: "2026-03-05",
        category: "cat-food",
        categoryLabel: "Food",
        categoryIcon: "utensils",
        description: "Groceries",
        amount: 50,
        formattedAmount: "R$50,00",
        isIncome: false,
        timing: "oneTime",
        readOnly: false,
      },
    ],
  },
];

const categories = [{ key: "cat-food", label: "Food" }];

const defaultProps = {
  groups,
  categories,
  total: 1,
  pageSize: 20,
  title: "TRANSACTIONS",
  searchPlaceholder: "Search transactions...",
  allCategoriesLabel: "ALL",
  noResultsLabel: "No results",
  emptyLabel: "No transactions yet",
  loadMoreLabel: "LOAD MORE",
};

describe("MonthlyTransactionsFilter", () => {
  beforeEach(() => {
    mockReplace.mockReset();
  });

  it("debounces the search box before updating the URL", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<MonthlyTransactionsFilter {...defaultProps} />);

    await user.type(
      screen.getByPlaceholderText("Search transactions..."),
      "uber",
    );
    expect(mockReplace).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(300);

    expect(mockReplace).toHaveBeenCalledWith(
      "/en/monthly?month=2026-03&q=uber",
      { scroll: false },
    );
    vi.useRealTimers();
  });

  it("updates the category immediately, resetting pageSize", async () => {
    const user = userEvent.setup();
    render(<MonthlyTransactionsFilter {...defaultProps} pageSize={40} />);

    await user.click(screen.getByRole("combobox", { name: "Category" }));
    await user.click(await screen.findByRole("option", { name: "Food" }));

    expect(mockReplace).toHaveBeenCalledWith(
      "/en/monthly?month=2026-03&category=cat-food",
      { scroll: false },
    );
  });

  it("shows the Load more button only once loaded items fall short of the total", () => {
    const { unmount } = render(
      <MonthlyTransactionsFilter {...defaultProps} total={5} />,
    );
    expect(
      screen.getByRole("button", { name: "LOAD MORE" }),
    ).toBeInTheDocument();
    unmount();

    render(<MonthlyTransactionsFilter {...defaultProps} total={1} />);
    expect(
      screen.queryByRole("button", { name: "LOAD MORE" }),
    ).not.toBeInTheDocument();
  });

  it("bumps pageSize by the step when Load more is clicked", async () => {
    const user = userEvent.setup();
    render(
      <MonthlyTransactionsFilter {...defaultProps} total={5} pageSize={20} />,
    );

    await user.click(screen.getByRole("button", { name: "LOAD MORE" }));

    expect(mockReplace).toHaveBeenCalledWith(
      "/en/monthly?month=2026-03&pageSize=40",
      { scroll: false },
    );
  });
});

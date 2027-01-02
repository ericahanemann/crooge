import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { FirstExpense } from "./first-expense";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
// `Link` pulls in next-intl's navigation, which Vitest can't resolve.
vi.mock("@/i18n/navigation", () => ({
  Link: (props: React.ComponentProps<"a">) => <a {...props} />,
}));
vi.mock("@/features/friends/actions", () => ({
  listFriendsAction: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/categories/actions", () => ({
  listCategoriesAction: vi.fn().mockResolvedValue([]),
}));
vi.mock("@/features/transactions/actions");

it("opens the form for an expense", async () => {
  render(<FirstExpense />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: "+ ADD EXPENSE" }));
  expect(await screen.findByRole("dialog")).toHaveAccessibleName("ADD EXPENSE");
});

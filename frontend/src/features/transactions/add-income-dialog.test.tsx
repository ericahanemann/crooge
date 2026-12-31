import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listCategoriesAction } from "@/features/categories/actions";
import { todayISO } from "@/lib/format";
import { render } from "../../../tests/setup/test-utils";
import { createTransactionAction } from "./actions";
import { AddIncomeDialog } from "./add-income-dialog";

const mockRefresh = vi.fn();

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

vi.mock("@/features/categories/actions", () => ({
  listCategoriesAction: vi.fn(),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock("./actions", () => ({
  createTransactionAction: vi.fn(),
}));

const salaryCategory = {
  id: "cat-salary",
  kind: "income" as const,
  label: "Salary",
  icon: "briefcase",
  isFallback: false,
  isSystem: false,
};

async function openDialog() {
  const user = userEvent.setup();
  render(<AddIncomeDialog />);
  await user.click(screen.getByRole("button", { name: "+ ADD INCOME" }));
  return user;
}

describe("AddIncomeDialog", () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    vi.mocked(listCategoriesAction).mockResolvedValue([salaryCategory]);
    vi.mocked(createTransactionAction).mockResolvedValue({ ok: true });
  });

  it("fetches income categories on open and lists them in the picker", async () => {
    const user = await openDialog();

    expect(listCategoriesAction).toHaveBeenCalledWith("income");

    await user.click(screen.getByRole("combobox", { name: "CATEGORY" }));
    expect(await screen.findByText("Salary")).toBeInTheDocument();
  });

  it("prefixes the amount with the user's currency symbol, not a hardcoded $", async () => {
    await openDialog();
    expect(screen.getByText("R$")).toBeInTheDocument();
    expect(screen.queryByText("$")).not.toBeInTheDocument();
  });

  it("shows required/positive errors and doesn't submit when the form is empty", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findAllByText("Required")).toHaveLength(2); // description + category
    expect(screen.getByText("Must be a positive number")).toBeInTheDocument();
    expect(createTransactionAction).not.toHaveBeenCalled();

    // Which ones, for someone who can't see the messages under them.
    const amount = screen.getByLabelText("AMOUNT");
    expect(amount).toBeInvalid();
    expect(amount).toHaveAccessibleDescription("Must be a positive number");
    const category = screen.getByRole("combobox", { name: "CATEGORY" });
    expect(category).toBeInvalid();
    expect(category).toHaveAccessibleDescription("Required");
    expect(screen.getByLabelText("DATE")).toBeValid();
  });

  it("rejects a zero or negative amount", async () => {
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Freelance work");
    await user.type(screen.getByLabelText("AMOUNT"), "0");
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(screen.getByText("Must be a positive number")).toBeInTheDocument();
    expect(createTransactionAction).not.toHaveBeenCalled();
  });

  it("submits the transaction with the expected payload and closes on success", async () => {
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Freelance work");
    await user.type(screen.getByLabelText("AMOUNT"), "500");
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByText("Salary"));
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "income",
      description: "Freelance work",
      amount: 500,
      date: todayISO(),
      category: "cat-salary",
    });
    expect(mockRefresh).toHaveBeenCalled();

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  it("keep adding clears description/amount but keeps date/category, and shows an ack", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("checkbox"));
    await user.type(screen.getByLabelText("NAME"), "Freelance work");
    await user.type(screen.getByLabelText("AMOUNT"), "500");
    await user.click(screen.getByRole("combobox"));
    await user.click(await screen.findByText("Salary"));
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Added")).toBeInTheDocument();
    expect(screen.getByLabelText("NAME")).toHaveValue("");
    expect(screen.getByLabelText("AMOUNT")).toHaveValue("");
    expect(screen.getByLabelText("DATE")).toHaveValue(todayISO());
    // dialog stayed open
    expect(screen.getByRole("button", { name: "ADD" })).toBeInTheDocument();
  });

  // It used to show the backend's own message, which is always in English.
  it.each([
    [
      "the backend refuses it",
      () =>
        Promise.resolve({
          ok: false as const,
          code: "unknown" as const,
          message: "request failed",
        }),
    ],
    ["there's no connection", () => Promise.reject(new Error("offline"))],
  ])(
    "keeps the dialog open with a translated error when %s",
    async (_, failure) => {
      vi.mocked(createTransactionAction).mockImplementation(failure);
      const user = await openDialog();

      await user.type(screen.getByLabelText("NAME"), "Freelance work");
      await user.type(screen.getByLabelText("AMOUNT"), "500");
      await user.click(screen.getByRole("combobox"));
      await user.click(await screen.findByText("Salary"));
      await user.click(screen.getByRole("button", { name: "ADD" }));

      expect(
        await screen.findByText("Something went wrong. Please try again."),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("NAME")).toHaveValue("Freelance work");
      expect(screen.getByRole("button", { name: "ADD" })).toBeInTheDocument();
    },
  );
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listCategoriesAction } from "@/features/categories/actions";
import { payCreditCardBillAction } from "@/features/credit-cards/actions";
import { createTransactionAction } from "@/features/transactions/actions";
import { todayISO } from "@/lib/format";
import { render } from "../../../../tests/setup/test-utils";
import { AddCardExpenseDialog } from "./add-card-expense-dialog";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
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
  listCategoriesAction: vi.fn(),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock("@/features/transactions/actions", () => ({
  createTransactionAction: vi.fn(),
}));

vi.mock("@/features/credit-cards/actions", () => ({
  payCreditCardBillAction: vi.fn(),
}));

const travelCategory = {
  id: "cat-travel",
  kind: "expense" as const,
  label: "Travel",
  icon: "plane",
  isFallback: false,
  isSystem: false,
};

async function openDialog() {
  const user = userEvent.setup();
  render(<AddCardExpenseDialog cardId="card-1" billMonth="2026-03" />);
  await user.click(screen.getByRole("button", { name: "+ ADD" }));
  return user;
}

/**
 * Clicks the "Travel" option once the popup has finished mounting. Base UI
 * mounts the listbox with `pointer-events: none` for a frame, and user-event
 * refuses to click through that — on a slow CI runner `findByText` can resolve
 * inside that window, so retry the click until the option is interactive.
 */
async function pickTravel(user: ReturnType<typeof userEvent.setup>) {
  const option = await screen.findByText("Travel");
  await waitFor(() => user.click(option));
}

describe("AddCardExpenseDialog", () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    vi.mocked(listCategoriesAction).mockResolvedValue([travelCategory]);
    vi.mocked(createTransactionAction).mockResolvedValue({ ok: true });
    vi.mocked(payCreditCardBillAction).mockResolvedValue({ ok: true });
  });

  it("defaults to expense mode, showing description and category", async () => {
    await openDialog();

    expect(screen.getByLabelText("NAME")).toBeInTheDocument();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("shows the user's actual currency symbol on the amount field, not a hardcoded $", async () => {
    await openDialog();

    expect(screen.getByText("R$")).toBeInTheDocument();
    expect(screen.queryByText("$")).not.toBeInTheDocument();
  });

  it("switching to pay mode hides description/category and names the payment", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "PAYMENT" }));

    expect(
      screen.getByRole("dialog", { name: "PAY STATEMENT" }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("NAME")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
    ).toBeInTheDocument();
  });

  it("submits an expense with paymentMethod credit, the fixed card id, and timing one_time", async () => {
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Coffee");
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "15",
    );
    await user.click(screen.getByRole("combobox"));
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Coffee",
      category: "cat-travel",
      amount: 15,
      date: todayISO(),
      paymentMethod: "credit",
      creditCardId: "card-1",
      timing: "one_time",
    });
  });

  it("requires description and category in expense mode", async () => {
    const user = await openDialog();

    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "15",
    );
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findAllByText("Required")).toHaveLength(2);
    expect(createTransactionAction).not.toHaveBeenCalled();
  });

  it("pays the bill in pay mode without needing description/category", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "PAYMENT" }));
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "200",
    );
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(payCreditCardBillAction).toHaveBeenCalledWith(
      "card-1",
      "2026-03",
      200,
    );
  });

  it("maps a 422 to the credit-limit message in expense mode", async () => {
    vi.mocked(createTransactionAction).mockResolvedValue({
      ok: false,
      code: "credit_limit_exceeded",
      message: "purchase exceeds available credit",
    });
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Coffee");
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "15",
    );
    await user.click(screen.getByRole("combobox"));
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText(
        "This purchase exceeds the card's available credit",
      ),
    ).toBeInTheDocument();
  });

  it("offers installments and recurring timing, same as the monthly Add Expense dialog", async () => {
    await openDialog();

    expect(
      screen.getByRole("button", { name: "ONE-TIME" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "INSTALLMENTS" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "RECURRING" }),
    ).toBeInTheDocument();
  });

  it("submits an installment expense with the fixed card id and no payment-method field shown", async () => {
    const user = await openDialog();

    expect(
      screen.queryByRole("button", { name: /debit|pix/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));

    expect(screen.getByText("R$")).toBeInTheDocument();

    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "300");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "3");
    await user.type(screen.getByLabelText("NAME"), "Sofa");
    await user.click(screen.getByRole("combobox"));
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Sofa",
      category: "cat-travel",
      amount: 300,
      date: todayISO(),
      paymentMethod: "credit",
      creditCardId: "card-1",
      timing: "installments",
      installments: 3,
      frequency: undefined,
    });
  });

  it("submits a recurring expense with the fixed card id", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "RECURRING" }));
    await user.type(screen.getByLabelText("NAME"), "Gym");
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "100",
    );
    const combobox = screen
      .getAllByRole("combobox")
      .find((el) => el.id !== "card-expense-frequency");
    if (!combobox) throw new Error("category combobox not found");
    await user.click(combobox);
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Gym",
      category: "cat-travel",
      amount: 100,
      date: todayISO(),
      paymentMethod: "credit",
      creditCardId: "card-1",
      timing: "recurring",
      installments: undefined,
      frequency: "monthly",
    });
  });

  it("falls through to the generic message on a pay-mode failure (no credit-limit mapping there)", async () => {
    vi.mocked(payCreditCardBillAction).mockResolvedValue({
      ok: false,
      message: "bill not found",
    });
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "PAYMENT" }));
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "200",
    );
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
  });

  it("keep adding clears description/amount/installments but keeps timing/date/category, and only shows in expense mode", async () => {
    const user = await openDialog();

    expect(screen.getByRole("checkbox")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox"));
    await user.type(screen.getByLabelText("NAME"), "Coffee");
    await user.type(
      screen.getByLabelText("AMOUNT", { selector: "input" }),
      "15",
    );
    await user.click(screen.getByRole("combobox"));
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Added")).toBeInTheDocument();
    expect(screen.getByLabelText("NAME")).toHaveValue("");
    expect(screen.getByLabelText("AMOUNT", { selector: "input" })).toHaveValue(
      "",
    );
    expect(screen.getByRole("button", { name: "ADD" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "PAYMENT" }));
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("rejects installments above the backend's max instead of failing with a generic error", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));
    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "100");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "121");
    await user.type(screen.getByLabelText("NAME"), "Sofa");
    await user.click(screen.getByRole("combobox"));
    await pickTravel(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Must be at most 120")).toBeInTheDocument();
    expect(createTransactionAction).not.toHaveBeenCalled();
  });
});

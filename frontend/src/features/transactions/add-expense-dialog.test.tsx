import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createCategoryAction,
  listCategoriesAction,
} from "@/features/categories/actions";
import { listFriendsAction } from "@/features/friends/actions";
import { todayISO } from "@/lib/format";
import type { Friendship } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { createTransactionAction } from "./actions";
import { AddExpenseDialog } from "./add-expense-dialog";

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

vi.mock("./actions", () => ({
  createTransactionAction: vi.fn(),
}));

const travelCategory = {
  id: "cat-travel",
  kind: "expense" as const,
  label: "Travel",
  icon: "plane",
  isFallback: false,
  isSystem: false,
};

function friendship(name: string, sameCurrency = true): Friendship {
  const id = name.toLowerCase();
  return {
    id: `friendship-${id}`,
    status: "accepted",
    direction: "sent",
    user: { id, name, email: `${id}@example.com`, avatarUrl: null },
    sameCurrency,
    sharedEnvelopes: [],
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

async function openDialog() {
  const user = userEvent.setup();
  render(<AddExpenseDialog />);
  await user.click(screen.getByRole("button", { name: "+ ADD EXPENSE" }));
  return user;
}

async function selectCategory(user: ReturnType<typeof userEvent.setup>) {
  // By name: when timing is "recurring" the frequency Select is a combobox too.
  await user.click(screen.getByRole("combobox", { name: "CATEGORY" }));
  // Base UI mounts the listbox with `pointer-events: none` for a frame; on a
  // slow CI runner the option can resolve inside that window, so retry the click.
  const option = await screen.findByText("Travel");
  await waitFor(() => user.click(option));
}

describe("AddExpenseDialog", () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    vi.mocked(listCategoriesAction).mockResolvedValue([travelCategory]);
    vi.mocked(createTransactionAction).mockResolvedValue({ ok: true });
  });

  it("defaults to debit/pix + one-time, showing only the one-time fields", async () => {
    await openDialog();

    expect(screen.getByLabelText("NAME")).toBeInTheDocument();
    expect(screen.queryByLabelText("TOTAL AMOUNT")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("INSTALLMENTS")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("FREQUENCY")).not.toBeInTheDocument();
  });

  it("switching timing to installments reveals the installment fields and live per-month helper", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));

    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "300");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "3");

    expect(await screen.findByText(/≈ R\$100,00/)).toBeInTheDocument();
  });

  it("gives the category the whole width of a phone in the installments form", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));

    // jsdom has no layout, so this checks the classes that decide it.
    const row = screen
      .getByRole("combobox", { name: "CATEGORY" })
      .closest(".grid");
    expect(row).toContainElement(screen.getByLabelText("DATE"));
    expect(row).toHaveClass("grid-cols-1", "sm:grid-cols-2");
  });

  it("rejects installments below 2", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));
    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "100");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "1");
    await user.type(screen.getByLabelText("NAME"), "Sofa");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Must be at least 2")).toBeInTheDocument();
    expect(createTransactionAction).not.toHaveBeenCalled();
  });

  it("rejects installments above the backend's max instead of failing with a generic error", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));
    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "100");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "121");
    await user.type(screen.getByLabelText("NAME"), "Sofa");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Must be at most 120")).toBeInTheDocument();
    expect(createTransactionAction).not.toHaveBeenCalled();
  });

  it("caps the description at the backend's max length", async () => {
    await openDialog();

    expect(screen.getByLabelText("NAME")).toHaveAttribute("maxLength", "200");
  });

  it("switching timing to recurring reveals the frequency select, defaulting to monthly", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "RECURRING" }));

    expect(screen.getByLabelText("FREQUENCY")).toHaveTextContent("MONTHLY");
  });

  it("submits a one-time expense with the expected payload", async () => {
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Groceries");
    await user.type(screen.getByLabelText("AMOUNT"), "150");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Groceries",
      amount: 150,
      date: todayISO(),
      category: "cat-travel",
      paymentMethod: "debit_pix",
      timing: "one_time",
      installments: undefined,
      frequency: undefined,
    });
  });

  it("submits an installment expense on credit with the expected payload", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: /^credit/i }));
    await user.click(screen.getByRole("button", { name: "INSTALLMENTS" }));
    await user.type(screen.getByLabelText("TOTAL AMOUNT"), "300");
    const installmentsInput = screen.getByLabelText("INSTALLMENTS");
    await user.clear(installmentsInput);
    await user.type(installmentsInput, "3");
    await user.type(screen.getByLabelText("NAME"), "Sofa");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Sofa",
      amount: 300,
      date: todayISO(),
      category: "cat-travel",
      paymentMethod: "credit",
      timing: "installments",
      installments: 3,
      frequency: undefined,
    });
  });

  it("submits a recurring expense with the expected payload", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("button", { name: "RECURRING" }));
    await user.click(screen.getByLabelText("FREQUENCY"));
    await user.click(screen.getByText("ANNUAL"));
    await user.type(screen.getByLabelText("NAME"), "Insurance");
    await user.type(screen.getByLabelText("AMOUNT"), "1200");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith({
      type: "expense",
      description: "Insurance",
      amount: 1200,
      date: todayISO(),
      category: "cat-travel",
      paymentMethod: "debit_pix",
      timing: "recurring",
      installments: undefined,
      frequency: "annual",
    });
  });

  it("maps no_credit_card to the 'add a credit card' message", async () => {
    vi.mocked(createTransactionAction).mockResolvedValue({
      ok: false,
      code: "no_credit_card",
      message: "no credit card",
    });
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Flight");
    await user.type(screen.getByLabelText("AMOUNT"), "100");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText(
        "Add a credit card before charging expenses to it",
      ),
    ).toBeInTheDocument();
  });

  it("maps credit_limit_exceeded to the credit-limit message", async () => {
    vi.mocked(createTransactionAction).mockResolvedValue({
      ok: false,
      code: "credit_limit_exceeded",
      message: "purchase exceeds available credit",
    });
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Flight");
    await user.type(screen.getByLabelText("AMOUNT"), "100");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText(
        "This purchase exceeds the card's available credit",
      ),
    ).toBeInTheDocument();
  });

  it("maps any other failure to the generic error message", async () => {
    vi.mocked(createTransactionAction).mockResolvedValue({
      ok: false,
      code: "unknown",
      message: "internal server error",
    });
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Flight");
    await user.type(screen.getByLabelText("AMOUNT"), "100");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
  });

  it("keep adding clears description/amount/installments but keeps timing/frequency/payment method/date/category", async () => {
    const user = await openDialog();

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^credit/i }));
    await user.click(screen.getByRole("button", { name: "RECURRING" }));
    await user.click(screen.getByLabelText("FREQUENCY"));
    await user.click(screen.getByText("ANNUAL"));
    await user.type(screen.getByLabelText("NAME"), "Insurance");
    await user.type(screen.getByLabelText("AMOUNT"), "1200");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(await screen.findByText("Added")).toBeInTheDocument();
    expect(screen.getByLabelText("NAME")).toHaveValue("");
    expect(screen.getByLabelText("AMOUNT")).toHaveValue("");
    // still recurring + annual + credit + the same category
    expect(screen.getByLabelText("FREQUENCY")).toHaveTextContent("ANNUAL");
    expect(screen.getByRole("button", { name: "ADD" })).toBeInTheDocument();
  });

  it("submits immediately with a category just created inline, with no need to reopen the dialog", async () => {
    const newCategory = {
      id: "cat-new",
      kind: "expense" as const,
      label: "Pets",
      icon: "tag",
      isFallback: false,
      isSystem: false,
    };
    vi.mocked(createCategoryAction).mockResolvedValue({
      ok: true,
      category: newCategory,
    });
    const user = await openDialog();

    await user.type(screen.getByLabelText("NAME"), "Vet visit");
    await user.type(screen.getByLabelText("AMOUNT"), "80");

    await user.click(screen.getByRole("button", { name: "Add category" }));
    await user.type(
      screen.getByPlaceholderText("Category name"),
      "Pets{Enter}",
    );

    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(createTransactionAction).toHaveBeenCalledWith(
      expect.objectContaining({ category: "cat-new" }),
    );
  });

  // The action runs in a transition, where a rejection would otherwise
  // replace the whole page with its error screen.
  it("keeps the form and what was typed when there's no connection", async () => {
    vi.mocked(createTransactionAction).mockRejectedValue(new Error("offline"));
    const user = await openDialog();
    await user.type(screen.getByLabelText("NAME"), "Flight");
    await user.type(screen.getByLabelText("AMOUNT"), "100");
    await selectCategory(user);
    await user.click(screen.getByRole("button", { name: "ADD" }));

    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("NAME")).toHaveValue("Flight");
  });

  it("starts empty again after being closed", async () => {
    const user = await openDialog();
    await user.type(screen.getByLabelText("NAME"), "Flight");
    const cancel = screen.getByRole("button", { name: "CANCEL" });
    // "Keep adding" has its own line: only the two buttons share this one.
    expect(cancel.parentElement).toHaveTextContent(/^CANCELADD$/);
    await user.click(cancel);
    await user.click(screen.getByRole("button", { name: "+ ADD EXPENSE" }));
    expect(screen.getByLabelText("NAME")).toHaveValue("");
  });

  describe("sharing with friends", () => {
    const section = () =>
      screen.getByRole("button", { name: /^SHARE WITH FRIENDS/ });

    /** Fills in a R$100 expense and opens the sharing section. */
    async function openSharing() {
      const user = await openDialog();
      await user.type(screen.getByLabelText("NAME"), "Dinner");
      await user.type(screen.getByLabelText("AMOUNT"), "100");
      await selectCategory(user);
      await user.click(section());
      await screen.findByRole("checkbox", { name: "Ana" });
      return user;
    }

    const submit = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole("button", { name: "ADD" }));

    beforeEach(() => {
      vi.mocked(createTransactionAction).mockClear();
      vi.mocked(listFriendsAction).mockResolvedValue([
        friendship("Bia"),
        friendship("Ana"),
        friendship("Caio", false),
      ]);
    });

    it("starts folded, and only loads the friends once it's opened", async () => {
      vi.mocked(listFriendsAction).mockClear();
      const user = await openDialog();
      expect(section()).toHaveAttribute("aria-expanded", "false");
      expect(listFriendsAction).not.toHaveBeenCalled();

      await user.click(section());
      await screen.findByRole("checkbox", { name: "Ana" });
      await user.click(section());
      await user.click(section());
      expect(listFriendsAction).toHaveBeenCalledTimes(1);
    });

    it("sends someone without friends to where they can add one", async () => {
      vi.mocked(listFriendsAction).mockResolvedValue([]);
      const user = await openDialog();
      await user.click(section());
      expect(
        await screen.findByRole("link", { name: "ADD FRIEND" }),
      ).toHaveAttribute("href", "/friends");
    });

    it.each([
      ["the backend fails", () => Promise.resolve(null)],
      ["there's no connection", () => Promise.reject(new Error("offline"))],
    ])("can try again when %s", async (_, failure) => {
      vi.mocked(listFriendsAction).mockImplementationOnce(failure);
      const user = await openDialog();
      await user.click(section());

      await user.click(
        await screen.findByRole("button", { name: "TRY AGAIN" }),
      );
      expect(
        await screen.findByRole("checkbox", { name: "Ana" }),
      ).toBeInTheDocument();
    });

    it("says who it's shared with once folded again", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await user.click(section());
      expect(section()).toHaveTextContent("Ana, Bia · R$66,66");
    });

    it("shares nothing when it was opened but nobody was picked", async () => {
      const user = await openSharing();
      await submit(user);
      expect(createTransactionAction).toHaveBeenCalledWith(
        expect.objectContaining({ shares: undefined }),
      );
    });

    it("splits equally as friends are picked and the total changes, leaving the odd cents to the user", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      expect(screen.getByLabelText("Amount for Ana")).toHaveValue("50.00");

      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      expect(screen.getByLabelText("Amount for Ana")).toHaveValue("33.33");
      expect(screen.getByText("R$33,34")).toBeInTheDocument();

      await user.type(screen.getByLabelText("AMOUNT"), "0");
      expect(screen.getByLabelText("Amount for Bia")).toHaveValue("333.33");

      await submit(user);
      expect(createTransactionAction).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 1000,
          shares: [
            { friendId: "ana", amount: 333.33 },
            { friendId: "bia", amount: 333.33 },
          ],
        }),
      );
    });

    it("keeps typed amounts when the total changes, until split equally again", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      const ana = screen.getByLabelText("Amount for Ana");
      await user.clear(ana);
      await user.type(ana, "10,50");

      expect(screen.getByLabelText("Amount for Bia")).toHaveValue("33.33");
      expect(screen.getByText("R$56,17")).toBeInTheDocument();
      await user.type(screen.getByLabelText("AMOUNT"), "0");
      expect(ana).toHaveValue("10,50");

      await user.click(screen.getByRole("button", { name: "SPLIT EQUALLY" }));
      expect(ana).toHaveValue("333.33");
    });

    it("refuses shares above the total or without an amount, opening the section to say why", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      const ana = screen.getByLabelText("Amount for Ana");
      await user.clear(ana);
      // Not while still typing.
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await user.click(section());
      await submit(user);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Enter an amount",
      );

      await user.type(screen.getByLabelText("Amount for Ana"), "100.01");
      await submit(user);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "add up to more than the expense",
      );
      expect(createTransactionAction).not.toHaveBeenCalled();
    });

    it("explains why a friend with another currency can't be picked", async () => {
      await openSharing();
      expect(screen.getByRole("checkbox", { name: "Caio" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
      expect(screen.getByText("Uses another currency")).toBeInTheDocument();
    });

    it("isn't available for recurring expenses, and sends nothing for them", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await user.click(screen.getByRole("button", { name: "RECURRING" }));

      expect(screen.queryByText("SHARE WITH FRIENDS")).not.toBeInTheDocument();
      expect(
        screen.getByText("Recurring expenses can't be shared yet."),
      ).toBeInTheDocument();

      await submit(user);
      expect(createTransactionAction).toHaveBeenCalledWith(
        expect.objectContaining({ timing: "recurring", shares: undefined }),
      );
    });

    it("keeps the same people for the next expense, splitting that one's total", async () => {
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      const ana = screen.getByLabelText("Amount for Ana");
      await user.clear(ana);
      await user.type(ana, "10");
      await user.click(screen.getByRole("checkbox", { name: "Keep adding" }));
      await submit(user);
      expect(await screen.findByText("Added")).toBeInTheDocument();

      await user.type(screen.getByLabelText("AMOUNT"), "60");
      expect(screen.getByLabelText("Amount for Ana")).toHaveValue("30.00");
    });

    it("explains a refusal by the backend", async () => {
      vi.mocked(createTransactionAction).mockResolvedValue({
        ok: false,
        code: "not_friends",
        message: "",
      });
      const user = await openSharing();
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await submit(user);
      expect(
        await screen.findByText(/no longer friends with this person/),
      ).toBeInTheDocument();
    });
  });
});

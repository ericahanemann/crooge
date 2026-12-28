import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listCategoriesAction } from "@/features/categories/actions";
import { listFriendsAction } from "@/features/friends/actions";
import type { ExpenseShare, Friendship } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { updateTransactionAction } from "./actions";
import {
  type EditableTransaction,
  EditTransactionDialog,
} from "./edit-transaction-dialog";

const mockRefresh = vi.fn();

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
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
  updateTransactionAction: vi.fn(),
}));

const travelCategory = {
  id: "cat-travel",
  kind: "expense" as const,
  label: "Travel",
  icon: "plane",
  isFallback: false,
  isSystem: false,
};

const oneTimeExpense: EditableTransaction = {
  id: "t1",
  description: "Groceries",
  amount: 150,
  date: "2026-03-05",
  category: "cat-travel",
  isIncome: false,
  timing: "oneTime",
  paymentMethod: "debit_pix",
};

const installmentExpense: EditableTransaction = {
  id: "t2",
  description: "Sofa",
  amount: 100,
  date: "2026-03-05",
  category: "cat-travel",
  isIncome: false,
  timing: "installment",
  paymentMethod: "credit",
  creditCardId: "card-1",
};

const oneTimeCreditExpense: EditableTransaction = {
  id: "t3",
  description: "Flight",
  amount: 500,
  date: "2026-03-05",
  category: "cat-travel",
  isIncome: false,
  timing: "oneTime",
  paymentMethod: "credit",
  creditCardId: "card-9",
};

describe("EditTransactionDialog", () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    vi.mocked(listCategoriesAction).mockResolvedValue([travelCategory]);
    vi.mocked(updateTransactionAction).mockResolvedValue({ ok: true });
  });

  it("shows every field, pre-filled, for a one-time transaction", async () => {
    render(
      <EditTransactionDialog
        transaction={oneTimeExpense}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText("NAME")).toHaveValue("Groceries");
    expect(screen.getByLabelText("AMOUNT")).toHaveValue("150");
    expect(screen.getByLabelText("DATE")).toHaveValue("2026-03-05");
    expect(
      screen.queryByText(/only the name and category can be edited/i),
    ).not.toBeInTheDocument();
  });

  it("only shows description + category for a series occurrence, plus a notice", async () => {
    render(
      <EditTransactionDialog
        transaction={installmentExpense}
        open
        onOpenChange={vi.fn()}
      />,
    );

    expect(await screen.findByLabelText("NAME")).toHaveValue("Sofa");
    expect(screen.queryByLabelText("AMOUNT")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("DATE")).not.toBeInTheDocument();
    expect(
      screen.getByText(/its amount and date can't be edited/i),
    ).toBeInTheDocument();
  });

  it("hides the payment-method toggle when fixedCreditCardId is set", async () => {
    render(
      <EditTransactionDialog
        transaction={oneTimeExpense}
        open
        onOpenChange={vi.fn()}
        fixedCreditCardId="card-1"
      />,
    );

    await screen.findByLabelText("NAME");
    expect(screen.queryByText("DEBIT / PIX")).not.toBeInTheDocument();
    expect(screen.queryByText("CREDIT")).not.toBeInTheDocument();
  });

  it("still validates description/category on a locked series row", async () => {
    const user = userEvent.setup();
    render(
      <EditTransactionDialog
        transaction={installmentExpense}
        open
        onOpenChange={vi.fn()}
      />,
    );

    const description = await screen.findByLabelText("NAME");
    await user.clear(description);
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(await screen.findByText("Required")).toBeInTheDocument();
    expect(updateTransactionAction).not.toHaveBeenCalled();
  });

  it("preserves the row's existing creditCardId when payment method is unchanged", async () => {
    const user = userEvent.setup();
    render(
      <EditTransactionDialog
        transaction={oneTimeCreditExpense}
        open
        onOpenChange={vi.fn()}
      />,
    );

    await screen.findByLabelText("NAME");
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(updateTransactionAction).toHaveBeenCalledWith("t3", {
      description: "Flight",
      category: "cat-travel",
      amount: 500,
      date: "2026-03-05",
      paymentMethod: "credit",
      creditCardId: "card-9",
    });
  });

  it("submits the update and closes on success", async () => {
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    render(
      <EditTransactionDialog
        transaction={oneTimeExpense}
        open
        onOpenChange={onOpenChange}
      />,
    );

    const description = await screen.findByLabelText("NAME");
    await user.clear(description);
    await user.type(description, "Weekly groceries");
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(updateTransactionAction).toHaveBeenCalledWith(
      "t1",
      expect.objectContaining({ description: "Weekly groceries" }),
    );
    expect(mockRefresh).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("maps credit_limit_exceeded to the credit-limit message, and any other failure to generic", async () => {
    vi.mocked(updateTransactionAction).mockResolvedValueOnce({
      ok: false,
      code: "credit_limit_exceeded",
      message: "purchase exceeds available credit",
    });
    const user = userEvent.setup();
    render(
      <EditTransactionDialog
        transaction={oneTimeExpense}
        open
        onOpenChange={vi.fn()}
      />,
    );

    await screen.findByLabelText("NAME");
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(
      await screen.findByText(
        "This purchase exceeds the card's available credit",
      ),
    ).toBeInTheDocument();
  });

  describe("sharing with friends", () => {
    const ana = { id: "ana", name: "Ana", avatarUrl: null };
    const bia = { id: "bia", name: "Bia", avatarUrl: null };
    const friendship = (user: typeof ana): Friendship => ({
      id: `friendship-${user.id}`,
      status: "accepted",
      direction: "sent",
      user: { ...user, email: `${user.id}@example.com` },
      sameCurrency: true,
      sharedEnvelopes: [],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    const share = (
      friend: typeof ana,
      overrides: Partial<ExpenseShare> = {},
    ): ExpenseShare => ({
      id: `share-${friend.id}`,
      friend,
      amount: 50,
      status: "pending",
      ...overrides,
    });

    const section = () =>
      screen.getByRole("button", { name: /^SHARE WITH FRIENDS/ });

    async function openEdit(transaction: EditableTransaction) {
      render(
        <EditTransactionDialog
          transaction={transaction}
          open
          onOpenChange={vi.fn()}
        />,
      );
      const user = userEvent.setup();
      await user.click(section());
      await screen.findByRole("checkbox", { name: "Bia" });
      return user;
    }

    const save = (user: ReturnType<typeof userEvent.setup>) =>
      user.click(screen.getByRole("button", { name: "SAVE" }));
    const sent = () => vi.mocked(updateTransactionAction).mock.lastCall?.[1];

    beforeEach(() => {
      vi.mocked(updateTransactionAction).mockClear();
      vi.mocked(listFriendsAction).mockResolvedValue([
        friendship(ana),
        friendship(bia),
      ]);
    });

    it("shows the current shares, and doesn't send them when only something else changed", async () => {
      const user = await openEdit({ ...oneTimeExpense, shares: [share(ana)] });
      expect(screen.getByLabelText("Amount for Ana")).toHaveValue("50.00");
      expect(screen.getByRole("checkbox", { name: "Bia" })).not.toBeChecked();

      await user.type(screen.getByLabelText("NAME"), "!");
      await save(user);
      expect(sent()).toMatchObject({ description: "Groceries!" });
      expect(sent()).not.toHaveProperty("shares");
    });

    it("shares an expense that wasn't shared", async () => {
      const user = await openEdit(oneTimeExpense);
      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      await save(user);
      expect(sent()?.shares).toEqual([{ friendId: "bia", amount: 75 }]);
    });

    it("says who it's shared with before being opened", async () => {
      render(
        <EditTransactionDialog
          transaction={{
            ...oneTimeExpense,
            shares: [share(ana), share(bia, { status: "declined" })],
          }}
          open
          onOpenChange={vi.fn()}
        />,
      );
      // Bia declined, so what she was asked for isn't owed.
      expect(section()).toHaveTextContent("Ana, Bia · R$50,00");
    });

    it("drops the share of someone who is unpicked", async () => {
      const user = await openEdit({ ...oneTimeExpense, shares: [share(ana)] });
      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await save(user);
      expect(sent()?.shares).toEqual([]);
    });

    it("locks a paid share, and splits only the rest", async () => {
      const user = await openEdit({
        ...oneTimeExpense,
        shares: [share(ana, { status: "paid" })],
      });
      expect(screen.getByLabelText("Amount for Ana")).toBeDisabled();
      expect(screen.getByRole("checkbox", { name: "Ana" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );

      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      await user.click(screen.getByRole("button", { name: "SPLIT EQUALLY" }));
      // R$150, less the R$50 Ana already paid.
      expect(screen.getByLabelText("Amount for Bia")).toHaveValue("50.00");
      await save(user);
      expect(sent()?.shares).toEqual([{ friendId: "bia", amount: 50 }]);
    });

    it("doesn't count a declined share until it's sent again", async () => {
      const user = await openEdit({
        ...oneTimeExpense,
        shares: [share(ana, { status: "declined" })],
      });
      expect(screen.getByText(/^Declined\./)).toBeInTheDocument();
      expect(screen.getByText("R$150,00")).toBeInTheDocument();

      const amount = screen.getByLabelText("Amount for Ana");
      await user.clear(amount);
      await user.type(amount, "40");
      expect(screen.getByText("R$110,00")).toBeInTheDocument();
    });

    it("keeps someone who is no longer a friend, who can only be removed", async () => {
      vi.mocked(listFriendsAction).mockResolvedValue([friendship(bia)]);
      const user = await openEdit({ ...oneTimeExpense, shares: [share(ana)] });
      expect(await screen.findByText("No longer your friend")).toBeVisible();
      expect(screen.getByLabelText("Amount for Ana")).toBeDisabled();

      await user.click(screen.getByRole("checkbox", { name: "Ana" }));
      await user.click(screen.getByRole("checkbox", { name: "Bia" }));
      await save(user);
      expect(sent()?.shares).toEqual([{ friendId: "bia", amount: 75 }]);
    });

    it("won't lower the amount below what is shared", async () => {
      const user = await openEdit({ ...oneTimeExpense, shares: [share(ana)] });
      const amount = screen.getByLabelText("AMOUNT");
      await user.clear(amount);
      await user.type(amount, "40");
      await save(user);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "add up to more than the expense",
      );
      expect(updateTransactionAction).not.toHaveBeenCalled();
    });

    it("applies to the later installments too, and says so", async () => {
      const user = await openEdit({
        ...installmentExpense,
        amount: 33.33,
        // Each rounded on its own, so a cent above the installment.
        shares: [share(ana, { amount: 16.67 }), share(bia, { amount: 16.67 })],
      });
      expect(
        screen.getByText(/also apply to the later unpaid installments/),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(/only the name and category can be edited/),
      ).not.toBeInTheDocument();

      await save(user);
      expect(updateTransactionAction).toHaveBeenCalled();
    });

    it("isn't offered for incomes or recurring expenses", async () => {
      for (const transaction of [
        { ...oneTimeExpense, isIncome: true },
        { ...oneTimeExpense, timing: "recurring" as const },
      ]) {
        const { unmount } = render(
          <EditTransactionDialog
            transaction={transaction}
            open
            onOpenChange={vi.fn()}
          />,
        );
        await screen.findByLabelText("NAME");
        expect(
          screen.queryByText("SHARE WITH FRIENDS"),
        ).not.toBeInTheDocument();
        unmount();
      }
    });
  });
});

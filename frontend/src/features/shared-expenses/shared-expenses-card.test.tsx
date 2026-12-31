import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listCategoriesAction } from "@/features/categories/actions";
import { todayISO } from "@/lib/format";
import type { SharedExpense, SharedExpenseList } from "@/lib/types";
import { fireEvent, render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import { SharedExpensesCard } from "./shared-expenses-card";

const router = { refresh: vi.fn(), replace: vi.fn() };

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/friends",
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("@/features/categories/actions", () => ({
  listCategoriesAction: vi.fn(),
  createCategoryAction: vi.fn(),
  updateCategoryAction: vi.fn(),
  deleteCategoryAction: vi.fn(),
}));

vi.mock("./actions");

const ana = { id: "user-ana", name: "Ana", avatarUrl: null };
const bia = { id: "user-bia", name: "Bia", avatarUrl: null };

function share(overrides: Partial<SharedExpense> = {}): SharedExpense {
  return {
    id: "share-1",
    user: ana,
    description: "Dinner",
    date: "2026-05-13",
    totalAmount: 200,
    amount: 100,
    status: "pending",
    canUndo: false,
    ...overrides,
  };
}

function list(...items: SharedExpense[]): SharedExpenseList {
  return { items, total: items.length };
}

type Props = ComponentProps<typeof SharedExpensesCard>;

function card(props: Partial<Props>) {
  return (
    <SharedExpensesCard
      direction="owedByMe"
      balances={[]}
      due={list()}
      upcoming={list()}
      paid={list()}
      {...props}
    />
  );
}

function renderCard(props: Partial<Props>) {
  const view = render(card(props));
  return { user: userEvent.setup(), ...view };
}

async function pickCategory(user: ReturnType<typeof userEvent.setup>) {
  await dialog();
  await user.click(screen.getByRole("combobox"));
  await user.click(await screen.findByText("Food"));
}

const dialog = async () => within(await screen.findByRole("dialog"));

describe("SharedExpensesCard", () => {
  // The card loads it on demand, and the first time can take longer than
  // `findByRole` waits on a busy machine.
  beforeAll(async () => {
    await import("./share-dialog");
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listCategoriesAction).mockResolvedValue([
      {
        id: "cat-food",
        kind: "expense",
        label: "Food",
        icon: "utensils",
        isFallback: false,
        isSystem: false,
      },
    ]);
    for (const action of Object.values(actions)) {
      vi.mocked(action).mockResolvedValue({ ok: true });
    }
  });

  it("totals what is due, without listing it per person, and says when there's nothing", () => {
    const { rerender } = renderCard({
      balances: [
        { user: ana, owedByMe: 100, owedToMe: 0, unpaidCount: 1 },
        { user: bia, owedByMe: 20.5, owedToMe: 999, unpaidCount: 2 },
      ],
      due: list(share()),
    });

    expect(screen.getByText("R$120,50")).toBeInTheDocument();
    expect(screen.queryByText("R$20,50")).not.toBeInTheDocument();
    expect(screen.queryByText(/999/)).not.toBeInTheDocument();

    rerender(card({}));
    expect(screen.getByText("Nothing to pay right now")).toBeInTheDocument();
  });

  it("shows the installment, and the total only when the share isn't all of it", () => {
    renderCard({
      due: list(
        share({ installmentCurrent: 2, installmentTotal: 6 }),
        share({ id: "share-2", description: "Taxi", totalAmount: 100 }),
      ),
    });

    const [dinner, taxi] = screen.getAllByRole("listitem");
    expect(within(dinner as HTMLElement).getByText("INST. 2/6")).toBeVisible();
    expect(
      within(dinner as HTMLElement).getByText("of R$200,00"),
    ).toBeVisible();
    expect(
      within(taxi as HTMLElement).queryByText(/^of /),
    ).not.toBeInTheDocument();
  });

  describe("paying", () => {
    async function openPay(props: Partial<Props> = {}) {
      const view = renderCard({ due: list(share()), ...props });
      await view.user.click(
        screen.getByRole("button", { name: "MARK AS PAID" }),
      );
      await dialog();
      return view;
    }

    it("sends the amount on screen, the date and the category, then closes", async () => {
      const { user } = await openPay();
      await pickCategory(user);
      await user.click(screen.getByRole("button", { name: "CONFIRM" }));

      expect(actions.payShareAction).toHaveBeenCalledWith("share-1", {
        amount: 100,
        date: todayISO(),
        category: "cat-food",
      });
      expect(router.refresh).toHaveBeenCalled();
      await waitFor(() =>
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
      );
    });

    it("requires a category and refuses a future date", async () => {
      const { user } = await openPay();
      fireEvent.change(screen.getByLabelText("DATE"), {
        target: { value: "2999-01-01" },
      });
      await user.click(screen.getByRole("button", { name: "CONFIRM" }));

      expect(screen.getByText("Required")).toBeInTheDocument();
      expect(screen.getByText("Can't be in the future")).toBeInTheDocument();
      expect(actions.payShareAction).not.toHaveBeenCalled();
    });

    it("shows a changed amount in the open dialog and pays that one", async () => {
      vi.mocked(actions.payShareAction).mockResolvedValueOnce({
        ok: false,
        code: "share_amount_changed",
      });
      const { user, rerender } = await openPay();
      await pickCategory(user);
      await user.click(screen.getByRole("button", { name: "CONFIRM" }));

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "The amount has just changed",
      );
      expect(router.refresh).toHaveBeenCalled();

      // What `router.refresh()` brings back.
      rerender(card({ due: list(share({ amount: 120 })) }));
      expect((await dialog()).getByText(/R\$120,00/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "CONFIRM" }));

      expect(actions.payShareAction).toHaveBeenLastCalledWith(
        "share-1",
        expect.objectContaining({ amount: 120 }),
      );
    });
  });

  // Refreshing without a connection makes Next leave for the browser's
  // offline page, taking the open dialog with it.
  it("stays put, without refreshing, when a request doesn't go through", async () => {
    vi.mocked(actions.payShareAction).mockRejectedValue(new Error("offline"));
    vi.mocked(actions.declineShareAction).mockRejectedValue(
      new Error("offline"),
    );
    const { user } = renderCard({ due: list(share()) });

    await user.click(screen.getByRole("button", { name: "MARK AS PAID" }));

    await dialog();
    await pickCategory(user);
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));
    expect(await (await dialog()).findByRole("alert")).toHaveTextContent(
      "Something went wrong",
    );
    await user.click(screen.getByRole("button", { name: "CANCEL" }));

    await user.click(screen.getByRole("button", { name: "DECLINE" }));
    await user.click((await dialog()).getByRole("button", { name: "DECLINE" }));
    expect(
      await (await dialog()).findByText(/Something went wrong/),
    ).toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("asks the owner only for the date when marking as received", async () => {
    const { user } = renderCard({
      direction: "owedToMe",
      due: list(share()),
    });
    expect(
      screen.queryByRole("button", { name: "DECLINE" }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "MARK AS RECEIVED" }));

    await dialog();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));

    expect(actions.receiveShareAction).toHaveBeenCalledWith("share-1", {
      amount: 100,
      date: todayISO(),
    });
  });

  it("declines after confirming, warning about the later installments", async () => {
    const { user } = renderCard({
      due: list(share({ installmentCurrent: 1, installmentTotal: 3 })),
    });

    await user.click(screen.getByRole("button", { name: "DECLINE" }));
    expect(
      (await dialog()).getByText(/later installments/),
    ).toBeInTheDocument();
    await user.click((await dialog()).getByRole("button", { name: "DECLINE" }));

    expect(actions.declineShareAction).toHaveBeenCalledWith("share-1");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });

  describe("a share the owner marked as received", () => {
    const suggested = share({ status: "paid", friendExpense: "suggested" });

    it("offers to add the expense", async () => {
      const { user } = renderCard({ due: list(suggested) });
      expect(
        screen.getByText(/Ana marked this as received/),
      ).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "ADD EXPENSE" }));

      await dialog();
      await pickCategory(user);
      await user.click(screen.getByRole("button", { name: "CONFIRM" }));

      expect(actions.addShareExpenseAction).toHaveBeenCalledWith("share-1", {
        date: todayISO(),
        category: "cat-food",
      });
    });

    it("can be dismissed, and says so if that fails", async () => {
      vi.mocked(actions.dismissShareExpenseAction).mockResolvedValueOnce({
        ok: false,
        code: "share_not_paid",
      });
      const { user } = renderCard({ due: list(suggested) });

      await user.click(screen.getByRole("button", { name: "DISMISS" }));

      expect(actions.dismissShareExpenseAction).toHaveBeenCalledWith("share-1");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "This payment was already undone.",
      );
    });
  });

  describe("a declined share", () => {
    const declined = list(share({ status: "declined" }));

    it("can be corrected and sent again", async () => {
      const { user } = renderCard({ direction: "owedToMe", declined });
      expect(screen.getByText("DECLINED")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "RESEND" }));
      const amount = await screen.findByLabelText("AMOUNT");
      expect(amount).toHaveValue("100.00");
      await user.clear(amount);
      await user.type(amount, "0");
      await user.click(
        (await dialog()).getByRole("button", { name: "RESEND" }),
      );
      expect(screen.getByText("Must be a positive number")).toBeInTheDocument();

      await user.clear(amount);
      await user.type(amount, "80,50");
      await user.click(
        (await dialog()).getByRole("button", { name: "RESEND" }),
      );
      expect(actions.resendShareAction).toHaveBeenCalledWith("share-1", 80.5);
    });

    it("keeps the dialog open with the reason when it can't be sent", async () => {
      vi.mocked(actions.resendShareAction).mockResolvedValue({
        ok: false,
        code: "shares_exceed_amount",
      });
      const { user } = renderCard({ direction: "owedToMe", declined });

      await user.click(screen.getByRole("button", { name: "RESEND" }));
      await user.click(
        (await dialog()).getByRole("button", { name: "RESEND" }),
      );

      expect(await (await dialog()).findByRole("alert")).toHaveTextContent(
        "add up to more than the expense",
      );
    });

    it("can be removed", async () => {
      const { user } = renderCard({ direction: "owedToMe", declined });
      await user.click(screen.getByRole("button", { name: "REMOVE" }));
      await user.click(
        (await dialog()).getByRole("button", { name: "REMOVE" }),
      );
      expect(actions.dropShareAction).toHaveBeenCalledWith("share-1");
    });
  });

  describe("paid shares", () => {
    const paid = share({
      status: "paid",
      paidOn: "2026-05-19",
      canUndo: true,
    });

    it("start folded, and can be undone", async () => {
      const { user } = renderCard({ paid: list(paid) });
      const toggle = screen.getByRole("button", { name: "PAID (1)" });
      expect(toggle).toHaveAttribute("aria-expanded", "false");
      expect(
        screen.queryByRole("button", { name: "UNDO" }),
      ).not.toBeInTheDocument();

      await user.click(toggle);
      expect(screen.getByText(/^Paid on May 19/)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "UNDO" }));
      await user.click((await dialog()).getByRole("button", { name: "UNDO" }));

      expect(actions.undoPaymentAction).toHaveBeenCalledWith("share-1");
    });

    it("let the friend take back or add their own expense when the owner registered it", async () => {
      const { user } = renderCard({
        paid: list(
          share({ status: "paid", friendExpense: "added" }),
          share({ id: "share-2", status: "paid", friendExpense: "dismissed" }),
        ),
      });
      await user.click(screen.getByRole("button", { name: "PAID (2)" }));

      expect(
        screen.queryByRole("button", { name: "UNDO" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "ADD EXPENSE" }),
      ).toBeInTheDocument();
      await user.click(
        screen.getByRole("button", { name: "REMOVE MY EXPENSE" }),
      );
      expect(actions.removeShareExpenseAction).toHaveBeenCalledWith("share-1");
    });

    it("load more when there are more", async () => {
      const items = Array.from({ length: 20 }, (_, i) => ({
        ...paid,
        id: `share-${i}`,
      }));
      const { user } = renderCard({ paid: { items, total: 45 } });
      await user.click(screen.getByRole("button", { name: "PAID (45)" }));
      await user.click(screen.getByRole("button", { name: "LOAD MORE" }));
      expect(router.replace).toHaveBeenCalledWith(
        { pathname: "/friends", query: { paid: 40 } },
        { scroll: false },
      );
    });
  });

  it("lists upcoming installments folded, which the friend can decline", async () => {
    const { user } = renderCard({ upcoming: list(share()) });
    await user.click(screen.getByRole("button", { name: "UPCOMING (1)" }));
    expect(screen.getByRole("button", { name: "DECLINE" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "MARK AS PAID" }),
    ).not.toBeInTheDocument();
  });
});

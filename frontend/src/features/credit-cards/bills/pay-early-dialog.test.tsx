import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { payCreditCardBillAction } from "@/features/credit-cards/actions";
import type { CreditCardBill } from "@/lib/types";
import { render } from "../../../../tests/setup/test-utils";
import { PayEarlyDialog } from "./pay-early-dialog";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh, push: vi.fn() }),
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("@/features/credit-cards/actions", () => ({
  payCreditCardBillAction: vi.fn(),
}));

const futureBills: CreditCardBill[] = [
  {
    month: "2026-04",
    amount: 100,
    status: "future",
    closingDate: "2026-04-10",
    dueDate: "2026-04-20",
  },
  {
    month: "2026-05",
    amount: 200,
    status: "future",
    closingDate: "2026-05-10",
    dueDate: "2026-05-20",
  },
];

async function openDialog() {
  const user = userEvent.setup();
  render(<PayEarlyDialog cardId="card-1" futureBills={futureBills} />);
  await user.click(screen.getByRole("button", { name: /anticipate/i }));
  return user;
}

describe("PayEarlyDialog", () => {
  beforeEach(() => {
    mockRefresh.mockReset();
    vi.mocked(payCreditCardBillAction).mockReset();
    vi.mocked(payCreditCardBillAction).mockResolvedValue({ ok: true });
  });

  it("says there's nothing to anticipate when the card has no future bills", async () => {
    const user = userEvent.setup();
    render(<PayEarlyDialog cardId="card-1" futureBills={[]} />);
    await user.click(screen.getByRole("button", { name: /anticipate/i }));

    expect(
      screen.getByText(/no next statements to anticipate yet/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("SELECT STATEMENTS")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("AMOUNT")).not.toBeInTheDocument();
  });

  it("renders a row per future bill with its formatted month and amount", async () => {
    await openDialog();

    expect(screen.getByText("April 2026")).toBeInTheDocument();
    expect(screen.getByText("May 2026")).toBeInTheDocument();
    expect(screen.getByText("R$100,00")).toBeInTheDocument();
    expect(screen.getByText("R$200,00")).toBeInTheDocument();
  });

  it("disables confirm until at least one bill is selected", async () => {
    await openDialog();

    expect(screen.getByRole("button", { name: "CONFIRM" })).toBeDisabled();

    const user = userEvent.setup();
    await user.click(screen.getByText("April 2026"));

    expect(screen.getByRole("button", { name: "CONFIRM" })).not.toBeDisabled();
  });

  // With several bills each is paid at its own amount, so an edited total
  // used to be ignored without a word.
  it("auto-fills the amount to the sum of selected bills, editable only for a single one", async () => {
    const user = await openDialog();
    const amount = screen.getByLabelText("AMOUNT");

    await user.click(screen.getByText("April 2026"));
    expect(amount).toHaveValue("100.00");
    await user.clear(amount);
    await user.type(amount, "80");
    expect(amount).toHaveValue("80");

    await user.click(screen.getByText("May 2026"));
    expect(amount).toHaveValue("300.00");
    expect(amount).toBeDisabled();

    await user.click(screen.getByText("April 2026"));
    expect(amount).toHaveValue("200.00");
    expect(amount).toBeEnabled();
  });

  it("passes an amount override when exactly one bill is selected", async () => {
    const user = await openDialog();

    await user.click(screen.getByText("April 2026"));
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));

    expect(payCreditCardBillAction).toHaveBeenCalledTimes(1);
    expect(payCreditCardBillAction).toHaveBeenCalledWith(
      "card-1",
      "2026-04",
      100,
    );
  });

  it("pays one bill per selection with no override when multiple are selected", async () => {
    const user = await openDialog();

    await user.click(screen.getByText("April 2026"));
    await user.click(screen.getByText("May 2026"));
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));

    expect(payCreditCardBillAction).toHaveBeenCalledTimes(2);
    expect(payCreditCardBillAction).toHaveBeenCalledWith(
      "card-1",
      "2026-04",
      undefined,
    );
    expect(payCreditCardBillAction).toHaveBeenCalledWith(
      "card-1",
      "2026-05",
      undefined,
    );
  });

  it("reads a comma as the decimal separator, and refuses an amount that isn't one", async () => {
    const user = await openDialog();
    await user.click(screen.getByText("April 2026"));
    const amount = screen.getByLabelText("AMOUNT");
    await user.clear(amount);
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));
    expect(screen.getByText("Must be a positive number")).toBeInTheDocument();
    expect(payCreditCardBillAction).not.toHaveBeenCalled();

    await user.type(amount, "80,50");
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));
    expect(payCreditCardBillAction).toHaveBeenCalledWith(
      "card-1",
      "2026-04",
      80.5,
    );
  });

  // The paid one used to stay selected, so trying again could only fail.
  it("keeps only the bills that failed selected when part of a batch goes through", async () => {
    vi.mocked(payCreditCardBillAction)
      .mockResolvedValueOnce({ ok: true })
      .mockResolvedValueOnce({ ok: false, message: "bill not found" });
    const user = await openDialog();

    await user.click(screen.getByText("April 2026"));
    await user.click(screen.getByText("May 2026"));
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));

    expect(
      await screen.findByText("Something went wrong. Please try again."),
    ).toBeInTheDocument();
    expect(mockRefresh).toHaveBeenCalled();
    expect(
      screen.getByRole("checkbox", { name: /April 2026/ }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: /May 2026/ })).toBeChecked();
    expect(screen.getByLabelText("AMOUNT")).toHaveValue("200.00");
  });

  it("refreshes and resets on success", async () => {
    const user = await openDialog();

    await user.click(screen.getByText("April 2026"));
    await user.click(screen.getByRole("button", { name: "CONFIRM" }));

    expect(mockRefresh).toHaveBeenCalled();
  });
});

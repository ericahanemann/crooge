import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayISO } from "@/lib/format";
import type { EnvelopeDetail } from "@/lib/types";
import { fireEvent, render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import {
  EnvelopeMenu,
  EnvelopeMoneyActions,
  UpdateValueButton,
} from "./envelope-actions";

const router = { refresh: vi.fn(), replace: vi.fn() };

vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
vi.mock("./actions");

const envelope: EnvelopeDetail = {
  id: "env-1",
  name: "Trip",
  total: 100,
  deposited: 100,
  withdrawn: 0,
  yielded: 0,
  available: 100,
  taxed: 0,
  archived: false,
  emergency: false,
  entries: { items: [], total: 0 },
  withdrawable: [{ net: 100, tax: 0 }],
};
const empty = {
  ...envelope,
  total: 0,
  available: 0,
  deposited: 0,
  withdrawable: [],
};

function renderActions(overrides: Partial<EnvelopeDetail> = {}) {
  render(<EnvelopeMoneyActions envelope={{ ...envelope, ...overrides }} />);
  return userEvent.setup();
}

const amountField = () => screen.getByLabelText("AMOUNT");
const save = () => screen.getByRole("button", { name: "SAVE" });

describe("EnvelopeMoneyActions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const action of [
      actions.depositAction,
      actions.withdrawAction,
      actions.setValueAction,
      actions.updateEnvelopeAction,
      actions.deleteEnvelopeAction,
    ]) {
      vi.mocked(action).mockResolvedValue({ ok: true });
    }
  });

  it("puts the main action last, like the dialogs do", () => {
    renderActions();
    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["TAKE OUT", "ADD MONEY"]);
  });

  it("adds money, dated today unless changed", async () => {
    const user = renderActions();

    await user.click(screen.getByRole("button", { name: "ADD MONEY" }));
    await screen.findByRole("dialog");
    await user.type(amountField(), "250,50");
    await user.click(save());

    expect(actions.depositAction).toHaveBeenCalledWith("env-1", {
      amount: 250.5,
      date: todayISO(),
    });
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(router.refresh).toHaveBeenCalled();
  });

  it("refuses a date in the future", async () => {
    const user = renderActions();

    await user.click(screen.getByRole("button", { name: "ADD MONEY" }));
    await screen.findByRole("dialog");
    await user.type(amountField(), "10");
    fireEvent.change(screen.getByLabelText("DATE"), {
      target: { value: "2999-01-01" },
    });
    await user.click(save());

    expect(screen.getByText("Can't be in the future")).toBeInTheDocument();
    expect(actions.depositAction).not.toHaveBeenCalled();
  });

  it("doesn't take out more than there is", async () => {
    const user = renderActions();

    await user.click(screen.getByRole("button", { name: "TAKE OUT" }));
    await screen.findByRole("dialog");
    await user.type(amountField(), "100.01");
    await user.click(save());

    expect(screen.getByLabelText("AMOUNT")).toBeInvalid();
    expect(screen.getByLabelText("AMOUNT")).toHaveAccessibleDescription(
      "There is only R$100,00 here",
    );
    expect(actions.withdrawAction).not.toHaveBeenCalled();
  });

  it("takes everything out, whatever amount arrived", async () => {
    const user = renderActions();

    await user.click(screen.getByRole("button", { name: "TAKE OUT" }));
    await screen.findByRole("dialog");
    await user.click(
      screen.getByRole("checkbox", { name: "Take everything out (R$100,00)" }),
    );
    expect(
      screen.getByText(
        "Type what actually arrived. The difference counts as yield.",
      ),
    ).toBeInTheDocument();
    const received = screen.getByLabelText("YOU RECEIVED");
    expect(received).toHaveValue("100.00");
    await user.clear(received);
    await user.type(received, "103,20");
    await user.click(save());

    expect(actions.withdrawAction).toHaveBeenCalledWith("env-1", {
      amount: 103.2,
      date: todayISO(),
      everything: true,
    });
  });

  it("says how much more goes to taxes, and stops at what's left after them", async () => {
    const user = renderActions({
      total: 110,
      available: 107,
      yielded: 10,
      withdrawable: [
        { net: 50, tax: 2 },
        { net: 57, tax: 1 },
      ],
    });

    await user.click(screen.getByRole("button", { name: "TAKE OUT" }));
    await screen.findByRole("dialog");
    expect(
      screen.getByRole("checkbox", { name: "Take everything out (R$107,00)" }),
    ).toBeInTheDocument();
    await user.type(amountField(), "25");
    expect(
      screen.getByText("About R$1,00 more goes to taxes."),
    ).toBeInTheDocument();
    await user.clear(amountField());
    await user.type(amountField(), "108");
    await user.click(save());

    expect(screen.getByText("There is only R$107,00 here")).toBeInTheDocument();
    expect(actions.withdrawAction).not.toHaveBeenCalled();
  });

  it("warns about a withdrawal the bank doesn't allow yet, but records it", async () => {
    const user = renderActions({ availableFrom: "2999-01-15" });

    await user.click(screen.getByRole("button", { name: "TAKE OUT" }));
    await screen.findByRole("dialog");
    expect(
      screen.getByText(/only allows this from Jan 15, 2999/),
    ).toBeInTheDocument();
    await user.type(amountField(), "10");
    await user.click(save());

    expect(actions.withdrawAction).toHaveBeenCalled();
  });

  it("corrects the value, even down to zero", async () => {
    const user = userEvent.setup();
    render(<UpdateValueButton envelope={envelope} />);

    await user.click(screen.getByRole("button", { name: "UPDATE VALUE" }));
    await screen.findByRole("dialog");
    expect(screen.queryByLabelText("DATE")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("HOW MUCH IS THERE NOW?"), "0");
    await user.click(save());

    expect(actions.setValueAction).toHaveBeenCalledWith("env-1", {
      value: 0,
      date: todayISO(),
    });
  });

  it("has no value to correct once archived", () => {
    render(<UpdateValueButton envelope={{ ...empty, archived: true }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("stays open and explains it when the backend refuses", async () => {
    vi.mocked(actions.withdrawAction).mockResolvedValue({
      ok: false,
      code: "insufficient_funds",
    });
    const user = renderActions();

    await user.click(screen.getByRole("button", { name: "TAKE OUT" }));
    await screen.findByRole("dialog");
    await user.type(amountField(), "50");
    await user.click(save());

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The envelope wouldn't have enough money on that date.",
    );
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("has nothing to take out of an empty envelope", () => {
    renderActions(empty);
    expect(screen.getByRole("button", { name: "TAKE OUT" })).toBeDisabled();
  });

  it("only offers to reopen an archived envelope", async () => {
    const user = renderActions({ ...empty, archived: true });

    expect(
      screen.queryByRole("button", { name: "ADD MONEY" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "REOPEN" }));

    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith("env-1", {
      archived: false,
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});

describe("EnvelopeMenu", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(actions.deleteEnvelopeAction).mockResolvedValue({ ok: true });
    vi.mocked(actions.updateEnvelopeAction).mockResolvedValue({ ok: true });
  });

  const emergency = () =>
    screen.getByRole("button", { name: "Use as emergency fund" });

  it("becomes the emergency one in one tap, and stops in another", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<EnvelopeMenu envelope={envelope} />);
    expect(emergency()).toHaveAttribute("aria-pressed", "false");

    await user.click(emergency());
    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith("env-1", {
      emergency: true,
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));

    rerender(<EnvelopeMenu envelope={{ ...envelope, emergency: true }} />);
    expect(emergency()).toHaveAttribute("aria-pressed", "true");
    await user.click(emergency());
    expect(actions.updateEnvelopeAction).toHaveBeenLastCalledWith("env-1", {
      emergency: false,
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks before taking the place of another emergency one", async () => {
    const user = userEvent.setup();
    render(<EnvelopeMenu envelope={{ ...envelope, otherEmergency: "Fund" }} />);

    await user.click(emergency());
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(
      "The dashboard will count Trip instead of Fund.",
    );
    expect(actions.updateEnvelopeAction).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "CHANGE" }));

    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith("env-1", {
      emergency: true,
    });
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it("says so when the emergency one couldn't be changed", async () => {
    vi.mocked(actions.updateEnvelopeAction).mockResolvedValue({
      ok: false,
      code: "envelope_archived",
    });
    const user = userEvent.setup();
    render(<EnvelopeMenu envelope={envelope} />);

    await user.click(emergency());

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("can't make an archived one the emergency one", () => {
    render(<EnvelopeMenu envelope={{ ...empty, archived: true }} />);
    expect(
      screen.queryByRole("button", { name: "Use as emergency fund" }),
    ).not.toBeInTheDocument();
  });

  it("offers archiving only while empty", () => {
    const { rerender } = render(<EnvelopeMenu envelope={envelope} />);
    const archive = () =>
      screen.queryByRole("button", { name: "Archive envelope" });
    expect(archive()).not.toBeInTheDocument();

    rerender(<EnvelopeMenu envelope={empty} />);
    expect(archive()).toBeInTheDocument();
  });

  it("warns that deleting changes past months, then goes back to the list", async () => {
    const user = userEvent.setup();
    render(<EnvelopeMenu envelope={envelope} />);

    await user.click(screen.getByRole("button", { name: "Delete envelope" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("their balances will change");
    await user.click(within(dialog).getByRole("button", { name: "DELETE" }));

    expect(actions.deleteEnvelopeAction).toHaveBeenCalledWith("env-1");
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith("/savings"),
    );
  });
});

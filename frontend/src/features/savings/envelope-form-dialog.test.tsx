import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayISO } from "@/lib/format";
import type { Envelope } from "@/lib/types";
import { fireEvent, render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import { EnvelopeFormDialog } from "./envelope-form-dialog";

const router = { refresh: vi.fn() };

vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
vi.mock("./actions");

const envelope: Envelope = {
  id: "env-1",
  name: "Trip",
  total: 100,
  deposited: 100,
  withdrawn: 0,
  yielded: 0,
  goal: { amount: 1000, date: "2027-10-01" },
  archived: false,
};

function open(props: { envelope?: Envelope } = {}) {
  const onOpenChange = vi.fn();
  render(<EnvelopeFormDialog open onOpenChange={onOpenChange} {...props} />);
  return { user: userEvent.setup(), onOpenChange };
}

describe("EnvelopeFormDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(actions.createEnvelopeAction).mockResolvedValue({ ok: true });
    vi.mocked(actions.updateEnvelopeAction).mockResolvedValue({ ok: true });
  });

  it("only needs a name", async () => {
    const { user, onOpenChange } = open();

    await user.click(screen.getByRole("button", { name: "CREATE" }));
    expect(screen.getByText("Required")).toBeInTheDocument();
    expect(actions.createEnvelopeAction).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText("NAME"), "Trip");
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith({
      name: "Trip",
      starting: undefined,
      goal: undefined,
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("sends what was already saved and the goal, reading a decimal comma", async () => {
    const { user } = open();

    await user.type(screen.getByLabelText("NAME"), "Trip");
    await user.type(screen.getByLabelText("ALREADY SAVED"), "1500,50");
    await user.type(screen.getByLabelText("GOAL"), "10000");
    fireEvent.change(screen.getByLabelText("BY"), {
      target: { value: "2027-10-01" },
    });
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith({
      name: "Trip",
      starting: { amount: 1500.5, date: todayISO() },
      goal: { amount: 10000, date: "2027-10-01" },
    });
  });

  it("explains what's wrong instead of dropping it", async () => {
    const { user } = open();

    await user.type(screen.getByLabelText("NAME"), "Trip");
    await user.type(screen.getByLabelText("ALREADY SAVED"), "abc");
    fireEvent.change(screen.getByLabelText("BY"), {
      target: { value: "2027-10-01" },
    });
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(
      screen.getByText("Enter an amount, or leave it empty"),
    ).toBeInTheDocument();
    expect(screen.getByText("A date needs an amount")).toBeInTheDocument();
    expect(actions.createEnvelopeAction).not.toHaveBeenCalled();
  });

  it("removes the goal when it's cleared while editing", async () => {
    const { user } = open({ envelope });

    expect(screen.queryByLabelText("ALREADY SAVED")).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText("GOAL"));
    fireEvent.change(screen.getByLabelText("BY"), { target: { value: "" } });
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith("env-1", {
      name: "Trip",
      goal: null,
    });
  });
});

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { todayISO } from "@/lib/format";
import type { Envelope, EnvelopeInvite } from "@/lib/types";
import { fireEvent, render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import { EnvelopeFormDialog } from "./envelope-form-dialog";

const router = { refresh: vi.fn(), push: vi.fn() };

vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
const auth = { user: { currency: "BRL" } };
vi.mock("@/features/auth/auth-provider", () => ({ useAuth: () => auth }));
vi.mock("./actions");

const envelope: Envelope = {
  id: "env-1",
  name: "Trip",
  total: 100,
  deposited: 100,
  withdrawn: 0,
  yielded: 0,
  available: 100,
  taxed: 0,
  goal: { amount: 1000, date: "2027-10-01" },
  archived: false,
  emergency: false,
};

function open(
  props: {
    envelope?: Envelope;
    invite?: EnvelopeInvite;
    emergency?: { suggestedGoal?: number };
  } = {},
) {
  const onOpenChange = vi.fn();
  render(<EnvelopeFormDialog open onOpenChange={onOpenChange} {...props} />);
  return { user: userEvent.setup(), onOpenChange };
}

describe("EnvelopeFormDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.user.currency = "BRL";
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
      yield: { cdiPercent: 100, investment: "cdb" },
      availableFrom: undefined,
    });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(router.refresh).toHaveBeenCalled();
  });

  it("starts the emergency one with a name and the suggested goal, which can be changed", async () => {
    const { user } = open({ emergency: { suggestedGoal: 9003 } });

    expect(
      screen.getByRole("dialog", { name: "NEW EMERGENCY FUND" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("NAME")).toHaveValue("Emergency fund");
    const goal = screen.getByLabelText("GOAL");
    expect(goal).toHaveValue("9003.00");
    const hint = "6 months of your typical spending.";
    expect(screen.getByText(hint)).toBeInTheDocument();

    // No longer what was suggested.
    await user.clear(goal);
    await user.type(goal, "12000");
    expect(screen.queryByText(hint)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Emergency fund",
        goal: { amount: 12000 },
        emergency: true,
      }),
    );
  });

  it("leaves the emergency one's goal empty without enough history to suggest one", () => {
    open({ emergency: {} });

    expect(screen.getByLabelText("NAME")).toHaveValue("Emergency fund");
    expect(screen.getByLabelText("GOAL")).toHaveValue("");
    expect(screen.getByText(/How much you want to save/)).toBeInTheDocument();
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

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith(
      expect.objectContaining({
        starting: { amount: 1500.5, date: todayISO() },
        goal: { amount: 10000, date: "2027-10-01" },
      }),
    );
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

    // This one doesn't yield, and editing something else doesn't change that.
    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith("env-1", {
      name: "Trip",
      goal: null,
      yield: null,
      availableFrom: null,
    });
  });

  it("sends how it yields, with a decimal comma", async () => {
    const { user } = open();

    await user.type(screen.getByLabelText("NAME"), "Trip");
    const percent = screen.getByLabelText("% OF CDI");
    await user.clear(percent);
    await user.type(percent, "102,5");
    fireEvent.change(screen.getByLabelText("AVAILABLE FROM"), {
      target: { value: "2027-12-28" },
    });
    await user.click(screen.getByRole("button", { name: "LCI / LCA" }));
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith(
      expect.objectContaining({
        yield: { cdiPercent: 102.5, investment: "lci_lca" },
        availableFrom: "2027-12-28",
      }),
    );
  });

  it("stops yielding when told so, dropping the date that came with it", async () => {
    const { user } = open({
      envelope: {
        ...envelope,
        yield: { cdiPercent: 110, investment: "cdb", annualPercent: 13.65 },
        availableFrom: "2027-12-28",
      },
    });

    expect(screen.getByLabelText("% OF CDI")).toHaveValue("110");
    await user.click(screen.getByRole("button", { name: "DOESN'T YIELD" }));
    expect(screen.queryByLabelText("% OF CDI")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(actions.updateEnvelopeAction).toHaveBeenCalledWith(
      "env-1",
      expect.objectContaining({ yield: null, availableFrom: null }),
    );
  });

  it("joins a shared envelope with one's own part, and goes to it", async () => {
    vi.mocked(actions.acceptInviteAction).mockResolvedValue({
      ok: true,
      envelopeId: "env-9",
    });
    const { user } = open({
      invite: {
        id: "invite-1",
        name: "Japan",
        invitedBy: { id: "ana", name: "Ana", avatarUrl: null },
      },
    });

    const dialog = screen.getByRole("dialog", { name: "JOIN Japan" });
    expect(dialog).toHaveTextContent(/The others will see how much you have/);
    // Those belong to everyone.
    expect(screen.queryByLabelText("NAME")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("GOAL")).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("ALREADY SAVED"), "200");
    await user.click(screen.getByRole("button", { name: "JOIN" }));

    expect(actions.acceptInviteAction).toHaveBeenCalledWith("invite-1", {
      starting: { amount: 200, date: todayISO() },
      yield: { cdiPercent: 100, investment: "cdb" },
      availableFrom: undefined,
    });
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: "/savings",
        query: { envelope: "env-9" },
      }),
    );
  });

  it.each([
    [true, 1],
    [false, 0],
  ])(
    "only lets the manager change the name and goal (manager: %s)",
    async (isManager, count) => {
      const { user } = open({
        envelope: {
          ...envelope,
          shared: {
            isManager,
            total: 1,
            available: 1,
            members: [],
            invites: [],
          },
        },
      });

      expect(screen.queryAllByLabelText("NAME")).toHaveLength(count);
      expect(screen.queryAllByLabelText("GOAL")).toHaveLength(count);
      await user.click(screen.getByRole("button", { name: "SAVE" }));

      const sent = vi.mocked(actions.updateEnvelopeAction).mock.calls[0]?.[1];
      expect(sent && "name" in sent).toBe(isManager);
      expect(sent && "goal" in sent).toBe(isManager);
    },
  );

  it("refuses a percentage that can't be right", async () => {
    const { user } = open();

    await user.type(screen.getByLabelText("NAME"), "Trip");
    await user.type(screen.getByLabelText("% OF CDI"), "00");
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(
      screen.getByText("Must be between 0.01 and 500"),
    ).toBeInTheDocument();
    expect(actions.createEnvelopeAction).not.toHaveBeenCalled();
  });

  it("doesn't offer the CDI in another currency", async () => {
    auth.user.currency = "USD";
    const { user } = open();

    expect(
      screen.queryByRole("button", { name: "FOLLOWS THE CDI" }),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("NAME"), "Trip");
    await user.click(screen.getByRole("button", { name: "CREATE" }));

    expect(actions.createEnvelopeAction).toHaveBeenCalledWith(
      expect.objectContaining({ yield: undefined }),
    );
  });
});

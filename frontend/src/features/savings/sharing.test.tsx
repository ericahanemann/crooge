import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listFriendsAction } from "@/features/friends/actions";
import type { Envelope, Friendship, SharedEnvelope } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import { EnvelopeMenu } from "./envelope-actions";
import { EnvelopeInvitesCard } from "./envelope-invites-card";
import { MembersList } from "./members-list";

const router = { refresh: vi.fn(), replace: vi.fn(), push: vi.fn() };

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => router,
  Link: ({ children }: { children: React.ReactNode }) => (
    <a href="/">{children}</a>
  ),
}));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
vi.mock("@/features/friends/actions", () => ({ listFriendsAction: vi.fn() }));
vi.mock("./actions");

const person = (name: string) => ({
  id: name.toLowerCase(),
  name,
  avatarUrl: null,
});

const shared = (isManager: boolean): SharedEnvelope => ({
  isManager,
  total: 50,
  available: 50,
  members: [
    { user: person("Olga"), isMe: isManager, isManager: true, total: 30 },
    { user: person("Bia"), isMe: !isManager, isManager: false, total: 20 },
  ],
  invites: [{ id: "invite-1", user: person("Carla") }],
});

const envelope = (overrides: Partial<Envelope> = {}): Envelope => ({
  id: "env-1",
  name: "Trip",
  total: 0,
  available: 0,
  deposited: 0,
  withdrawn: 0,
  taxed: 0,
  yielded: 0,
  archived: false,
  emergency: false,
  ...overrides,
});

function friend(name: string, sameCurrency = true): Friendship {
  return {
    id: `friendship-${name}`,
    status: "accepted",
    direction: "sent",
    user: { ...person(name), email: `${name}@example.test` },
    sameCurrency,
    sharedEnvelopes: [],
    createdAt: "2026-01-01T00:00:00Z",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const action of [
    actions.inviteFriendsAction,
    actions.removeMemberAction,
    actions.dropInviteAction,
  ]) {
    vi.mocked(action).mockResolvedValue({ ok: true });
  }
});

describe("inviting friends", () => {
  it("offers who can join, and says why the others can't", async () => {
    vi.mocked(listFriendsAction).mockResolvedValue([
      friend("Bia"),
      friend("Carla"),
      friend("Dora"),
      friend("Eva", false),
    ]);
    const user = userEvent.setup();
    render(<EnvelopeMenu envelope={envelope({ shared: shared(true) })} />);

    await user.click(screen.getByRole("button", { name: "Save together" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/will see how much you have here/);
    expect(
      await screen.findByRole("checkbox", { name: "Bia" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(dialog).toHaveTextContent("Already in");
    expect(dialog).toHaveTextContent("Waiting for an answer");
    expect(dialog).toHaveTextContent("Uses another currency");
    expect(screen.getByRole("button", { name: "INVITE" })).toBeDisabled();

    await user.click(screen.getByRole("checkbox", { name: "Dora" }));
    await user.click(screen.getByRole("button", { name: "INVITE" }));

    expect(actions.inviteFriendsAction).toHaveBeenCalledWith("env-1", ["dora"]);
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });
});

describe("EnvelopeMenu of a shared envelope", () => {
  it("lets anyone leave, but only the manager invite, and nobody archive", () => {
    const { rerender } = render(
      <EnvelopeMenu envelope={envelope({ shared: shared(false) })} />,
    );
    const button = (name: string) => screen.queryByRole("button", { name });
    expect(button("Leave shared envelope")).toBeInTheDocument();
    expect(button("Save together")).not.toBeInTheDocument();
    expect(button("Archive envelope")).not.toBeInTheDocument();

    rerender(<EnvelopeMenu envelope={envelope({ shared: shared(true) })} />);
    expect(button("Save together")).toBeInTheDocument();
  });

  it("leaves with one's own part", async () => {
    const user = userEvent.setup();
    render(<EnvelopeMenu envelope={envelope({ shared: shared(false) })} />);

    await user.click(
      screen.getByRole("button", { name: "Leave shared envelope" }),
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent(/becomes an envelope of your own/);
    await user.click(within(dialog).getByRole("button", { name: "LEAVE" }));

    expect(actions.removeMemberAction).toHaveBeenCalledWith("env-1", "bia");
  });
});

describe("MembersList", () => {
  it("shows each part, and lets the manager remove people and invitations", async () => {
    const user = userEvent.setup();
    render(<MembersList envelopeId="env-1" shared={shared(true)} />);

    expect(screen.getByText("R$30,00")).toBeInTheDocument();
    expect(screen.getByText("R$20,00")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Remove Bia" }));
    await user.click(screen.getByRole("button", { name: "REMOVE" }));
    expect(actions.removeMemberAction).toHaveBeenCalledWith("env-1", "bia");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole("button", { name: "Cancel the invitation to Carla" }),
    );
    await user.click(screen.getByRole("button", { name: "CANCEL INVITATION" }));
    expect(actions.dropInviteAction).toHaveBeenCalledWith("invite-1");
  });

  it("has nothing to click for the others", () => {
    render(<MembersList envelopeId="env-1" shared={shared(false)} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("EnvelopeInvitesCard", () => {
  const invites = [{ id: "invite-1", name: "Japan", invitedBy: person("Ana") }];

  it("isn't there without invitations", () => {
    render(<EnvelopeInvitesCard invites={[]} />);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
  });

  it("declines right away, and opens the form to join", async () => {
    const user = userEvent.setup();
    render(<EnvelopeInvitesCard invites={invites} />);
    expect(
      screen.getByText("Ana invited you to save together"),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "DECLINE" }));
    expect(actions.dropInviteAction).toHaveBeenCalledWith("invite-1");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());

    await user.click(screen.getByRole("button", { name: "JOIN" }));
    expect(
      await screen.findByRole("dialog", { name: "JOIN Japan" }),
    ).toBeInTheDocument();
  });
});

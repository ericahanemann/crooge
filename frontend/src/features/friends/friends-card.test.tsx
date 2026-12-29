import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Friendship } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { FriendsCard } from "./friends-card";

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("./actions");

const friend: Friendship = {
  id: "friendship-1",
  status: "accepted",
  direction: "sent",
  user: {
    id: "user-ana",
    name: "Ana",
    email: "ana@example.com",
    avatarUrl: null,
  },
  sameCurrency: true,
  sharedEnvelopes: [],
  createdAt: "2026-01-01T00:00:00.000Z",
};

async function openRemove(
  unpaidCounts: Record<string, number>,
  sharedEnvelopes: string[] = [],
) {
  render(
    <FriendsCard
      friends={[{ ...friend, sharedEnvelopes }]}
      unpaidCounts={unpaidCounts}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: "Remove Ana" }));
  await screen.findByRole("dialog");
}

describe("FriendsCard", () => {
  it("warns about unpaid shared expenses before removing a friend", async () => {
    await openRemove({ "user-ana": 2 });
    expect(
      screen.getByText(/2 unpaid shared expenses with Ana. They stay open/),
    ).toBeInTheDocument();
  });

  it("doesn't mention them when there are none", async () => {
    await openRemove({ "user-bia": 2 });
    expect(screen.queryByText(/unpaid shared/)).not.toBeInTheDocument();
    expect(screen.queryByText(/save together/)).not.toBeInTheDocument();
  });

  it("warns that shared envelopes go on", async () => {
    await openRemove({}, ["Trip", "House"]);
    expect(
      screen.getByText(/still save together in Trip, House.*leaves them/),
    ).toBeInTheDocument();
  });
});

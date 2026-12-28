import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Friendship } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { acceptFriendRequestAction, deleteFriendshipAction } from "./actions";
import { PendingRequestsCard } from "./pending-requests-card";

const refresh = vi.fn();
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("./actions", () => ({
  acceptFriendRequestAction: vi.fn(),
  deleteFriendshipAction: vi.fn(),
}));

function request(name: string, direction: Friendship["direction"]): Friendship {
  const id = name.toLowerCase();
  return {
    id: `request-${id}`,
    status: "pending",
    direction,
    user: { id, name, email: `${id}@example.com`, avatarUrl: null },
    sameCurrency: true,
    sharedEnvelopes: [],
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

const ERROR = "Something went wrong. Please try again.";

describe("PendingRequestsCard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(acceptFriendRequestAction).mockResolvedValue({ ok: true });
    vi.mocked(deleteFriendshipAction).mockResolvedValue({ ok: true });
  });

  it("accepts and declines a received request, and cancels a sent one", async () => {
    render(
      <PendingRequestsCard
        incoming={[request("Ana", "received")]}
        sent={[request("Bia", "sent")]}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Accept" }));
    expect(acceptFriendRequestAction).toHaveBeenCalledWith("request-ana");
    await userEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(deleteFriendshipAction).toHaveBeenCalledWith("request-ana");
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel request" }),
    );
    expect(deleteFriendshipAction).toHaveBeenLastCalledWith("request-bia");
    expect(refresh).toHaveBeenCalledTimes(3);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  // Both used to do nothing at all on screen.
  it("says so when the backend refuses, and refreshes since the request may be gone", async () => {
    vi.mocked(acceptFriendRequestAction).mockResolvedValue({
      ok: false,
      message: "friend request not found",
    });
    render(
      <PendingRequestsCard incoming={[request("Ana", "received")]} sent={[]} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Accept" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR);
    expect(refresh).toHaveBeenCalled();
  });

  it("says so without leaving the page when there's no connection, and can be tried again", async () => {
    vi.mocked(deleteFriendshipAction).mockRejectedValueOnce(
      new Error("offline"),
    );
    render(
      <PendingRequestsCard incoming={[request("Ana", "received")]} sent={[]} />,
    );

    const decline = screen.getByRole("button", { name: "Decline" });
    await userEvent.click(decline);
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR);
    expect(refresh).not.toHaveBeenCalled();

    await userEvent.click(decline);
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
    expect(refresh).toHaveBeenCalled();
  });
});

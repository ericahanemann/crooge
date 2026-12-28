import { describe, expect, it, vi } from "vitest";
import { render, screen } from "../../../tests/setup/test-utils";
import { FriendsBadge } from "./friends-badge";

const auth = vi.hoisted(() => ({ user: {} }));
vi.mock("@/features/auth/auth-provider", () => ({ useAuth: () => auth }));

describe("FriendsBadge", () => {
  it("adds friend requests and shared expenses together", () => {
    auth.user = { pendingFriendRequests: 1, pendingSharedExpenses: 3 };
    render(<FriendsBadge />);
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("shows nothing when neither needs the user", () => {
    auth.user = { pendingFriendRequests: 0, pendingSharedExpenses: 0 };
    render(<FriendsBadge />);
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });
});

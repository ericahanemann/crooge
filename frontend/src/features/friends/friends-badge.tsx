"use client";

import { useAuth } from "@/features/auth/auth-provider";

/** Everything waiting for the user on the Friends page: friend requests, shared expenses, and invitations to shared envelopes. */
export function FriendsBadge() {
  const { user } = useAuth();
  const count =
    (user?.pendingFriendRequests ?? 0) +
    (user?.pendingSharedExpenses ?? 0) +
    (user?.pendingEnvelopeInvites ?? 0);
  if (count === 0) return null;

  return (
    <span className="flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-highlight text-highlight-foreground text-xs font-sans font-semibold leading-none">
      {count}
    </span>
  );
}

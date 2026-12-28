import { prisma } from "../../lib/prisma.ts";
import { countPendingSharedExpenses } from "../shared-expenses/due.ts";

export interface PendingCounts {
  pendingFriendRequests: number;
  pendingSharedExpenses: number;
  pendingEnvelopeInvites: number;
}

/** What the menu badges show. Part of every response shaped like `GET /me`. */
export async function getPendingCounts(userId: string): Promise<PendingCounts> {
  const [pendingFriendRequests, pendingSharedExpenses, pendingEnvelopeInvites] =
    await Promise.all([
      prisma.friendship.count({
        where: { addresseeId: userId, status: "PENDING" },
      }),
      countPendingSharedExpenses(userId),
      prisma.envelopeInvite.count({ where: { userId } }),
    ]);
  return {
    pendingFriendRequests,
    pendingSharedExpenses,
    pendingEnvelopeInvites,
  };
}

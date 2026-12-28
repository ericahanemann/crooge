import { prisma } from "../../lib/prisma.ts";

/**
 * A share is due from the month of its expense on, and upcoming before that
 * — otherwise a purchase in 12 installments would land on the friend as 12
 * debts at once. The lists, the totals and the menu count all go through
 * here so they can't disagree.
 *
 * Uses the server's date in UTC. Around the turn of a month that's a few
 * hours off from the user's own, which only makes a share show up slightly
 * early or late.
 */
export function dueDateFilter(now = new Date()) {
  return { lt: startOfNextMonth(now) };
}

export function upcomingDateFilter(now = new Date()) {
  return { gte: startOfNextMonth(now) };
}

function startOfNextMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/**
 * How many shares are waiting for this user to do something: due ones they
 * owe, ones marked as received whose expense they were offered to add, and
 * their own that a friend declined. Declining an installment declines the
 * later ones too, so those count once per purchase.
 */
export async function countPendingSharedExpenses(
  userId: string,
): Promise<number> {
  const [owed, declined] = await Promise.all([
    prisma.sharedExpense.count({
      where: {
        friendId: userId,
        OR: [
          { status: "PENDING", date: dueDateFilter() },
          { expensePromptOpen: true },
        ],
      },
    }),
    prisma.sharedExpense.groupBy({
      by: ["seriesId"],
      where: { ownerId: userId, status: "DECLINED" },
    }),
  ]);
  return owed + declined.length;
}

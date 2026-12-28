import type { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import { dueDateFilter, upcomingDateFilter } from "./due.ts";
import { serializeSharedExpense } from "./serialize.ts";

/** Most shares returned per list, other than the paid ones. Beyond that only `total` tells how many there are. */
export const MAX_LISTED_SHARES = 100;

/**
 * Everything the Friends page shows about shared expenses, for one user.
 *
 * One read for the whole page rather than one per list: the lists are about
 * the same few people and purchases, so apart they looked those up again
 * each time (9 requests and 48 queries per page view). Here the lists and
 * their totals are read in parallel, then whatever they refer to is looked
 * up once for all of them. The number of queries doesn't depend on how many
 * shares or people there are.
 */
export async function getOverview(userId: string, paidPageSize: number) {
  const byMe = { friendId: userId };
  const toMe = { ownerId: userId };
  const either = { OR: [byMe, toMe] };
  const due = { status: "PENDING" as const, date: dueDateFilter() };
  const upcoming = { status: "PENDING" as const, date: upcomingDateFilter() };
  const byPair = ["ownerId", "friendId"] as ["ownerId", "friendId"];

  const [
    dueTotals,
    upcomingTotals,
    paidTotals,
    promptCount,
    declinedPurchases,
    dueByMe,
    upcomingByMe,
    paidByMe,
    dueToMe,
    upcomingToMe,
    paidToMe,
    declinedToMe,
  ] = await Promise.all([
    prisma.sharedExpense.groupBy({
      by: byPair,
      where: { ...either, ...due },
      _count: true,
      _sum: { amount: true },
    }),
    prisma.sharedExpense.groupBy({
      by: byPair,
      where: { ...either, ...upcoming },
      _count: true,
    }),
    prisma.sharedExpense.groupBy({
      by: byPair,
      where: { ...either, status: "PAID" },
      _count: true,
    }),
    prisma.sharedExpense.count({ where: { ...byMe, expensePromptOpen: true } }),
    prisma.sharedExpense.groupBy({
      by: ["seriesId"],
      where: { ...toMe, status: "DECLINED" },
    }),
    // A received share whose expense the user was offered to add is listed
    // with what they owe: it's waiting for them just the same.
    findShares({ ...byMe, OR: [due, { expensePromptOpen: true }] }),
    findShares({ ...byMe, ...upcoming }),
    findPaid(byMe, paidPageSize),
    findShares({ ...toMe, ...due }),
    findShares({ ...toMe, ...upcoming }),
    findPaid(toMe, paidPageSize),
    // Declining an installment declines the later ones too, so the first
    // one stands for the purchase.
    findShares({ ...toMe, status: "DECLINED" }, ["seriesId"]),
  ]);

  const lists = [
    dueByMe,
    upcomingByMe,
    paidByMe,
    dueToMe,
    upcomingToMe,
    paidToMe,
    declinedToMe,
  ];
  const shares = lists.flat();
  const unpaidPairs = [...dueTotals, ...upcomingTotals];
  const otherId = (pair: { ownerId: string; friendId: string }) =>
    pair.ownerId === userId ? pair.friendId : pair.ownerId;

  const [people, installments, settlements] = await Promise.all([
    prisma.user.findMany({
      where: {
        id: { in: [...new Set([...shares, ...unpaidPairs].map(otherId))] },
      },
      select: { id: true, name: true, avatarUrl: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    }),
    prisma.transaction.findMany({
      where: {
        id: { in: shares.flatMap((share) => share.transactionId ?? []) },
        installmentTotal: { not: null },
      },
      select: { id: true, installmentCurrent: true, installmentTotal: true },
    }),
    prisma.transaction.findMany({
      where: {
        settledShareId: {
          in: shares.filter((s) => s.status === "PAID").map((s) => s.id),
        },
      },
      select: { settledShareId: true, type: true, date: true },
    }),
  ]);

  const related = {
    people: new Map(people.map((person) => [person.id, person])),
    installments: new Map(installments.map((row) => [row.id, row])),
    settlements: Map.groupBy(settlements, (row) => row.settledShareId),
  };
  const list = (rows: typeof shares, total: number) => ({
    items: rows.map((row) => serializeSharedExpense(row, userId, related)),
    total,
  });
  const count = (
    totals: { ownerId: string; friendId: string; _count: number }[],
    side: "ownerId" | "friendId",
  ) =>
    totals.reduce(
      (sum, pair) => (pair[side] === userId ? sum + pair._count : sum),
      0,
    );

  return {
    balances: people
      .filter(({ id }) => unpaidPairs.some((pair) => otherId(pair) === id))
      .map((user) => ({
        user,
        owedByMe: Number(
          dueTotals.find((t) => t.ownerId === user.id)?._sum.amount ?? 0,
        ),
        owedToMe: Number(
          dueTotals.find((t) => t.friendId === user.id)?._sum.amount ?? 0,
        ),
        unpaidCount: unpaidPairs
          .filter((pair) => otherId(pair) === user.id)
          .reduce((sum, pair) => sum + pair._count, 0),
      })),
    owedByMe: {
      due: list(dueByMe, count(dueTotals, "friendId") + promptCount),
      upcoming: list(upcomingByMe, count(upcomingTotals, "friendId")),
      paid: list(paidByMe, count(paidTotals, "friendId")),
    },
    owedToMe: {
      due: list(dueToMe, count(dueTotals, "ownerId")),
      upcoming: list(upcomingToMe, count(upcomingTotals, "ownerId")),
      paid: list(paidToMe, count(paidTotals, "ownerId")),
      declined: list(declinedToMe, declinedPurchases.length),
    },
  };
}

/** Oldest first: what has been waiting the longest. */
function findShares(
  where: Prisma.SharedExpenseWhereInput,
  distinct?: ["seriesId"],
) {
  return prisma.sharedExpense.findMany({
    where,
    distinct,
    // `id` keeps the order stable: shares are inserted in bulk, so neither
    // `date` nor `createdAt` is unique.
    orderBy: [{ date: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: MAX_LISTED_SHARES,
  });
}

/** Most recent expense first. */
function findPaid(side: Prisma.SharedExpenseWhereInput, take: number) {
  return prisma.sharedExpense.findMany({
    where: { ...side, status: "PAID" },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take,
  });
}

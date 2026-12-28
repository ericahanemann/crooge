import { randomUUID } from "node:crypto";
import type { Prisma, Transaction } from "../../generated/prisma/client.ts";
import type { prisma } from "../../lib/prisma.ts";
import type { ShareInput } from "./schemas.ts";
import { type ExpenseShareRow, sharesInclude } from "./serialize.ts";
import {
  currencyMismatch,
  notFriends,
  shareNotFound,
  shareNotOpen,
  sharesExceedAmount,
  sharingNotSupported,
} from "./share-error.ts";
import { scaleShare, splitShare, toCents } from "./split.ts";

type DbClient = Prisma.TransactionClient | typeof prisma;

type ExpenseRow = Pick<
  Transaction,
  "id" | "description" | "date" | "amount" | "groupId"
>;

/**
 * Throws unless every given user is an accepted friend with the same
 * currency as the owner. Returns that currency. An id that doesn't exist and
 * one that isn't a friend get the same answer, so this can't be used to
 * probe which accounts exist.
 */
export async function assertCanShareWith(
  client: DbClient,
  ownerId: string,
  friendIds: string[],
): Promise<string> {
  const friendships = await client.friendship.findMany({
    where: {
      status: "ACCEPTED",
      OR: [
        { requesterId: ownerId, addresseeId: { in: friendIds } },
        { addresseeId: ownerId, requesterId: { in: friendIds } },
      ],
    },
    select: {
      requester: { select: { id: true, currency: true } },
      addressee: { select: { id: true, currency: true } },
    },
  });

  const friends = new Set(
    friendships.flatMap((f) => [f.requester.id, f.addressee.id]),
  );
  // The owner is on one side of every friendship, but can't owe themselves.
  friends.delete(ownerId);
  const [first] = friendships;
  if (!first || !friendIds.every((id) => friends.has(id))) {
    throw notFriends();
  }

  const { currency } = first.requester;
  const sameCurrency = friendships.every(
    (f) =>
      f.requester.currency === currency && f.addressee.currency === currency,
  );
  if (!sameCurrency) throw currencyMismatch();
  return currency;
}

/** Throws if the shares requested for a new expense add up to more than its total. */
export function assertSharesFit(shares: ShareInput[], totalAmount: number) {
  const sum = shares.reduce((acc, share) => acc + toCents(share.amount), 0);
  if (sum > toCents(totalAmount)) throw sharesExceedAmount();
}

/**
 * Creates the shares of a just-created expense, given every row it consists
 * of (one, or one per installment). `shares` holds each friend's part of the
 * whole purchase. A single insert however many rows and friends there are:
 * this runs inside the interactive transaction `create-transaction.ts`
 * keeps short on purpose.
 */
export async function createShares(
  tx: Prisma.TransactionClient,
  params: {
    ownerId: string;
    currency: string;
    expenses: ExpenseRow[];
    shares: ShareInput[];
  },
): Promise<Map<string, ExpenseShareRow[]>> {
  const { ownerId, currency, expenses, shares } = params;
  const expenseCents = expenses.map((expense) => toCents(expense.amount));

  const data = shares.flatMap(({ friendId, amount }) => {
    const seriesId = randomUUID();
    const cents = splitShare(toCents(amount), expenseCents);
    return expenses.flatMap((expense, i) => {
      const share = cents[i] ?? 0;
      // A few cents over many installments leaves some with nothing to pay.
      if (share <= 0) return [];
      return [
        newShare({ ownerId, friendId, currency, seriesId }, expense, share),
      ];
    });
  });

  const created = await tx.sharedExpense.createManyAndReturn({
    data,
    include: sharesInclude.shares.include,
  });
  created.sort((a, b) => a.friend.name.localeCompare(b.friend.name));
  return Map.groupBy(created, (share) => share.transactionId ?? "");
}

function newShare(
  common: {
    ownerId: string;
    friendId: string;
    currency: string;
    seriesId: string;
  },
  expense: ExpenseRow,
  shareCents: number,
) {
  return {
    ...common,
    transactionId: expense.id,
    description: expense.description,
    date: expense.date,
    totalAmount: expense.amount,
    amount: shareCents / 100,
  };
}

/**
 * Locks an expense, along with every other installment of the same
 * purchase. Whatever changes shares takes this lock first, so that two
 * edits can't each pass the sum check and exceed the expense together.
 *
 * Must run before anything else in the transaction locks one of these rows
 * or their shares: always taking them in the same order is what keeps two
 * such transactions from deadlocking. Not `async`, so that the query it
 * returns can also be used in a `prisma.$transaction([...])` batch.
 */
export function lockExpense(
  client: DbClient,
  expense: Pick<Transaction, "id" | "groupId">,
) {
  return expense.groupId
    ? client.$queryRaw`
        SELECT id FROM transactions WHERE group_id = ${expense.groupId}
        ORDER BY id FOR UPDATE
      `
    : client.$queryRaw`
        SELECT id FROM transactions WHERE id = ${expense.id} FOR UPDATE
      `;
}

/**
 * Brings an expense's shares in line with an edit. Call it after updating
 * the expense row in the same transaction: that update's row lock is what
 * serializes concurrent edits of a one-time expense (for installments, see
 * `lockExpense`).
 *
 * The expense's description, date and amount are always copied to its
 * unpaid shares. `shares`, when given, is the wanted set of unpaid shares:
 *
 * - Omitted friends with an unpaid share here are dropped.
 * - A new friend, or one whose amount changed, gets a pending share. That
 *   also resends a declined one.
 * - An entry equal to what's already there is left alone, whatever its
 *   status. The edit dialog sends back every share it was given, and saving
 *   a new description must not resend a declined share, or fail because one
 *   of the people is no longer a friend.
 *
 * On an installment, all of that applies to it and the later ones, except
 * to shares already paid.
 */
export async function updateShares(
  tx: Prisma.TransactionClient,
  ownerId: string,
  expense: Transaction,
  shares: ShareInput[] | undefined,
): Promise<void> {
  if (shares?.length && !isShareable(expense)) throw sharingNotSupported();

  const affected = shares
    ? await fromHereOn(tx, expense)
    : await tx.transaction.findMany({
        where: { id: expense.id },
        include: { shares: true },
      });
  const current = affected.find((row) => row.id === expense.id)?.shares ?? [];
  if (current.length === 0 && !shares?.length) return;

  await tx.sharedExpense.updateMany({
    where: { transactionId: expense.id, status: { not: "PAID" } },
    data: {
      description: expense.description,
      date: expense.date,
      totalAmount: expense.amount,
    },
  });

  if (shares) {
    await replaceUnpaidShares(tx, {
      ownerId,
      expense,
      affected,
      current,
      shares,
    });
  }

  await assertStoredSharesFit(tx, affected);
}

type ExpenseWithShares = Prisma.TransactionGetPayload<{
  include: { shares: true };
}>;

/** This expense and, for an installment, the later ones. */
function fromHereOn(
  tx: Prisma.TransactionClient,
  expense: ExpenseRow,
): Promise<ExpenseWithShares[]> {
  return tx.transaction.findMany({
    where: expense.groupId
      ? { groupId: expense.groupId, date: { gte: expense.date } }
      : { id: expense.id },
    include: { shares: true },
    orderBy: { date: "asc" },
  });
}

function isShareable(expense: Transaction): boolean {
  return (
    expense.type === "EXPENSE" &&
    expense.timing !== "RECURRING" &&
    expense.creditCardBillId === null &&
    expense.settledShareId === null
  );
}

async function replaceUnpaidShares(
  tx: Prisma.TransactionClient,
  params: {
    ownerId: string;
    expense: ExpenseRow;
    affected: ExpenseWithShares[];
    current: { friendId: string; amount: Prisma.Decimal; status: string }[];
    shares: ShareInput[];
  },
): Promise<void> {
  const { ownerId, expense, affected, current, shares } = params;

  const requested = new Set(shares.map((share) => share.friendId));
  const dropped = current.filter(
    (share) => share.status !== "PAID" && !requested.has(share.friendId),
  );
  if (dropped.length > 0) {
    await tx.sharedExpense.deleteMany({
      where: {
        transactionId: { in: affected.map((row) => row.id) },
        friendId: { in: dropped.map((share) => share.friendId) },
        status: { not: "PAID" },
      },
    });
  }

  const currentByFriend = new Map(current.map((s) => [s.friendId, s]));
  const changed = shares.filter((share) => {
    const existing = currentByFriend.get(share.friendId);
    return !existing || toCents(existing.amount) !== toCents(share.amount);
  });
  if (changed.length === 0) return;
  if (changed.some((s) => currentByFriend.get(s.friendId)?.status === "PAID")) {
    throw shareNotOpen();
  }
  await setShares(tx, { ownerId, expense, affected, shares: changed });
}

/**
 * Gives each of these friends a pending share with this amount, on every
 * affected expense they haven't already paid. Amounts are for `expense`.
 */
async function setShares(
  tx: Prisma.TransactionClient,
  params: {
    ownerId: string;
    expense: ExpenseRow;
    affected: ExpenseWithShares[];
    shares: ShareInput[];
  },
): Promise<void> {
  const { ownerId, expense, affected, shares } = params;
  const currency = await assertCanShareWith(
    tx,
    ownerId,
    shares.map((share) => share.friendId),
  );

  const toCreate = [];
  for (const { friendId, amount } of shares) {
    const existing = affected.flatMap((row) =>
      row.shares.filter((share) => share.friendId === friendId),
    );
    const seriesId = existing[0]?.seriesId ?? randomUUID();
    const existingByExpense = new Map(
      existing.map((share) => [share.transactionId, share]),
    );

    const idsByAmount = new Map<number, string[]>();
    for (const row of affected) {
      const cents = Math.max(
        scaleShare(
          toCents(amount),
          toCents(expense.amount),
          toCents(row.amount),
        ),
        1,
      );
      const share = existingByExpense.get(row.id);
      if (!share) {
        toCreate.push(
          newShare({ ownerId, friendId, currency, seriesId }, row, cents),
        );
      } else if (share.status !== "PAID") {
        idsByAmount.set(cents, [...(idsByAmount.get(cents) ?? []), share.id]);
      }
    }

    // Installments only differ in amount when the total doesn't divide
    // evenly, so this is one or two updates rather than one per row.
    for (const [cents, ids] of idsByAmount) {
      const { count } = await tx.sharedExpense.updateMany({
        where: { id: { in: ids }, status: { not: "PAID" } },
        data: { amount: cents / 100, status: "PENDING", currency },
      });
      // Someone paid one of them since `affected` was read.
      if (count !== ids.length) throw shareNotOpen();
    }
  }

  if (toCreate.length > 0) {
    await tx.sharedExpense.createMany({ data: toCreate });
  }
}

/**
 * Throws if any of these expenses now has shares adding up to more than its
 * amount. Declined shares don't count: nobody owes them. Installments get
 * one cent of slack per friend, since each share is rounded on its own.
 */
async function assertStoredSharesFit(
  tx: Prisma.TransactionClient,
  expenses: ExpenseRow[],
): Promise<void> {
  const totals = await tx.sharedExpense.groupBy({
    by: ["transactionId"],
    where: {
      transactionId: { in: expenses.map((expense) => expense.id) },
      status: { not: "DECLINED" },
    },
    _sum: { amount: true },
    _count: true,
  });
  const totalByExpense = new Map(totals.map((t) => [t.transactionId, t]));

  for (const expense of expenses) {
    const total = totalByExpense.get(expense.id);
    if (!total) continue;
    const slack = expense.groupId ? total._count : 0;
    if (toCents(total._sum.amount ?? 0) > toCents(expense.amount) + slack) {
      throw sharesExceedAmount();
    }
  }
}

/**
 * The owner changes one friend's share, or resends it if it was declined.
 * Unlike `updateShares`, the same amount as before also resends it.
 */
export async function changeShare(
  tx: Prisma.TransactionClient,
  ownerId: string,
  id: string,
  amount: number,
): Promise<void> {
  const { expense, friendId } = await lockShare(tx, { id, ownerId });
  const affected = await fromHereOn(tx, expense);
  await setShares(tx, {
    ownerId,
    expense,
    affected,
    shares: [{ friendId, amount }],
  });
  await assertStoredSharesFit(tx, affected);
}

/** The owner gives up on a share, and on the later installments' ones. */
export async function dropShare(
  tx: Prisma.TransactionClient,
  ownerId: string,
  id: string,
): Promise<void> {
  const share = await lockShare(tx, { id, ownerId });
  await tx.sharedExpense.deleteMany({
    where: {
      seriesId: share.seriesId,
      date: { gte: share.date },
      status: { not: "PAID" },
    },
  });
}

/** The friend says they don't owe a share, nor the later installments' ones. */
export async function declineShare(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
): Promise<void> {
  const share = await lockShare(tx, { id, friendId });
  if (share.status !== "PENDING") throw shareNotOpen();
  await tx.sharedExpense.updateMany({
    where: {
      seriesId: share.seriesId,
      date: { gte: share.date },
      status: "PENDING",
    },
    data: { status: "DECLINED" },
  });
}

/**
 * Loads an unpaid share with its expense locked. Read again after taking
 * the lock, since it may have been changed or removed while waiting for it.
 */
async function lockShare(
  tx: Prisma.TransactionClient,
  where: { id: string; ownerId?: string; friendId?: string },
) {
  const found = await tx.sharedExpense.findFirst({
    where,
    select: { transaction: { select: { id: true, groupId: true } } },
  });
  if (found?.transaction) await lockExpense(tx, found.transaction);

  const share = await tx.sharedExpense.findFirst({
    where,
    include: { transaction: true },
  });
  if (!share) throw shareNotFound();
  // Only a paid share can outlive its expense.
  if (share.status === "PAID" || !share.transaction) throw shareNotOpen();
  return { ...share, expense: share.transaction };
}

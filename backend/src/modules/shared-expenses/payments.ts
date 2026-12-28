import type { Prisma, SharedExpense } from "../../generated/prisma/client.ts";
import { ensureSystemCategory } from "../categories/ensure-system-category.ts";
import {
  categoryNotFound,
  currencyMismatch,
  expenseAlreadyAdded,
  shareAmountChanged,
  shareNotFound,
  shareNotOpen,
  shareNotPaid,
} from "./share-error.ts";
import { lockExpense } from "./shares.ts";
import { toCents } from "./split.ts";

/**
 * Paying and undoing are the one place where a user's action writes to
 * someone else's account (see "Per-user isolation" in the root
 * `AGENTS.md`). Everything written there goes through this file, and is
 * limited to the rows carrying the share's id in `settledShareId`.
 *
 * Every function runs inside a database transaction and starts with a
 * conditional update of the share. That both checks its state and locks it,
 * so when two requests race the second one sees what the first one did.
 */

/**
 * The friend registers that they paid: an expense for them and an income
 * for the owner. `amount` is what they saw on screen, so that a share the
 * owner has just changed isn't paid at a value they never agreed to.
 */
export async function payShare(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
  payment: { amount: number; date: Date; category: string },
): Promise<void> {
  const share = await settle(tx, { id, friendId }, "FRIEND", payment.amount);
  await createFriendExpense(tx, share, payment);
  await createOwnerIncome(tx, share, payment.date);
}

/**
 * The owner registers that the money arrived: only their own income. The
 * friend's account isn't touched, they're offered to add the expense
 * themselves.
 */
export async function receiveShare(
  tx: Prisma.TransactionClient,
  ownerId: string,
  id: string,
  payment: { amount: number; date: Date },
): Promise<void> {
  const share = await settle(tx, { id, ownerId }, "OWNER", payment.amount);
  await createOwnerIncome(tx, share, payment.date);
}

/** Moves a share from pending to paid, or throws the reason it can't be. */
async function settle(
  tx: Prisma.TransactionClient,
  where: { id: string; ownerId?: string; friendId?: string },
  settledBy: "OWNER" | "FRIEND",
  amount: number,
): Promise<SharedExpense> {
  const { count } = await tx.sharedExpense.updateMany({
    where: { ...where, status: "PENDING", amount: toCents(amount) / 100 },
    data: {
      status: "PAID",
      settledBy,
      expensePromptOpen: settledBy === "OWNER",
    },
  });

  const share = await tx.sharedExpense.findFirst({ where });
  if (!share) throw shareNotFound();
  if (count === 0) {
    throw share.status === "PENDING" ? shareAmountChanged() : shareNotOpen();
  }
  await assertSameCurrency(tx, share);
  return share;
}

/** Returns the currency both people of a share use, or throws if they differ. */
async function assertSameCurrency(
  tx: Prisma.TransactionClient,
  share: Pick<SharedExpense, "ownerId" | "friendId">,
): Promise<string> {
  const users = await tx.user.findMany({
    where: { id: { in: [share.ownerId, share.friendId] } },
    select: { currency: true },
  });
  const [first, second] = users;
  if (!first || first.currency !== second?.currency) throw currencyMismatch();
  return first.currency;
}

async function createOwnerIncome(
  tx: Prisma.TransactionClient,
  share: SharedExpense,
  date: Date,
): Promise<void> {
  const category = await ensureSystemCategory(
    tx,
    share.ownerId,
    "sharedExpenseRepayment",
  );
  await tx.transaction.create({
    data: {
      userId: share.ownerId,
      type: "INCOME",
      category,
      description: share.description,
      amount: share.amount,
      date,
      settledShareId: share.id,
    },
  });
}

async function createFriendExpense(
  tx: Prisma.TransactionClient,
  share: SharedExpense,
  { date, category }: { date: Date; category: string },
): Promise<void> {
  const found = await tx.category.findFirst({
    where: {
      id: category,
      userId: share.friendId,
      kind: "EXPENSE",
      isSystem: false,
    },
    select: { id: true },
  });
  if (!found) throw categoryNotFound();

  await tx.transaction.create({
    data: {
      userId: share.friendId,
      type: "EXPENSE",
      category,
      description: share.description,
      amount: share.amount,
      date,
      paymentMethod: "DEBIT_PIX",
      settledShareId: share.id,
    },
  });
}

/** The friend's side of a share the owner marked as received. */
const receivedByOwner = (friendId: string, id: string) => ({
  id,
  friendId,
  status: "PAID" as const,
  settledBy: "OWNER" as const,
});

/**
 * The friend adds the expense for a share the owner marked as received.
 * Still possible after dismissing the suggestion, so that isn't a dead end.
 */
export async function addFriendExpense(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
  payment: { date: Date; category: string },
): Promise<void> {
  const share = await updatePrompt(tx, friendId, id, false);
  const existing = await tx.transaction.count({
    where: { settledShareId: id, userId: friendId },
  });
  if (existing > 0) throw expenseAlreadyAdded();
  await assertSameCurrency(tx, share);
  await createFriendExpense(tx, share, payment);
}

/** The friend takes back an expense added with `addFriendExpense`, and is offered to add it again. */
export async function removeFriendExpense(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
): Promise<void> {
  await updatePrompt(tx, friendId, id, true);
  const { count } = await tx.transaction.deleteMany({
    where: { settledShareId: id, userId: friendId },
  });
  if (count === 0) throw shareNotFound();
}

/** The friend doesn't want the expense, e.g. because they had already added it by hand. */
export async function dismissFriendExpense(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
): Promise<void> {
  await updatePrompt(tx, friendId, id, false);
}

async function updatePrompt(
  tx: Prisma.TransactionClient,
  friendId: string,
  id: string,
  expensePromptOpen: boolean,
): Promise<SharedExpense> {
  const { count } = await tx.sharedExpense.updateMany({
    where: receivedByOwner(friendId, id),
    data: { expensePromptOpen },
  });
  if (count === 0) {
    // It may have been undone since the friend loaded the page.
    const share = await tx.sharedExpense.count({ where: { id, friendId } });
    throw share > 0 ? shareNotPaid() : shareNotFound();
  }
  return tx.sharedExpense.findUniqueOrThrow({ where: { id } });
}

/**
 * Takes a payment back: removes what it created on both sides and reopens
 * the share. The owner can undo any payment, the friend only their own.
 *
 * If the expense was deleted in the meantime there's nothing left to owe
 * for, so the share goes too. Locking the expense first settles the race
 * with that deletion, which takes the same lock: otherwise it could skip
 * the share for still being paid, just before this reopened it.
 */
export async function undoPayment(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<void> {
  const mine = {
    id,
    OR: [{ ownerId: userId }, { friendId: userId }],
  };
  const found = await tx.sharedExpense.findFirst({
    where: mine,
    include: { transaction: { select: { id: true, groupId: true } } },
  });
  if (!found) throw shareNotFound();
  if (found.status !== "PAID") throw shareNotPaid();
  if (found.friendId === userId && found.settledBy === "OWNER") {
    throw shareNotFound();
  }
  const currency = await assertSameCurrency(tx, found);

  if (found.transaction) await lockExpense(tx, found.transaction);
  const { count } = await tx.sharedExpense.updateMany({
    where: { id, status: "PAID", settledBy: found.settledBy },
    data: {
      status: "PENDING",
      settledBy: null,
      expensePromptOpen: false,
      currency,
    },
  });
  if (count === 0) throw shareNotPaid();
  await tx.transaction.deleteMany({ where: { settledShareId: id } });

  const { transaction: expense } = await tx.sharedExpense.findUniqueOrThrow({
    where: { id },
    include: { transaction: true },
  });
  if (!expense) {
    await tx.sharedExpense.delete({ where: { id } });
    return;
  }
  // The copies stopped following the expense while the share was paid.
  await tx.sharedExpense.update({
    where: { id },
    data: {
      description: expense.description,
      date: expense.date,
      totalAmount: expense.amount,
    },
  });
}

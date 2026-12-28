import type { Prisma } from "../../generated/prisma/client.ts";
import { SHARE_STATUS_TO_API } from "./schemas.ts";

const personSelect = { id: true, name: true, avatarUrl: true } as const;

/** Spread into a `Transaction` query's `include` to load what `serializeExpenseShare` needs. */
export const sharesInclude = {
  shares: {
    include: { friend: { select: personSelect } },
    // Shares are inserted in bulk, so `createdAt` can't order them.
    orderBy: [{ friend: { name: "asc" } }, { friendId: "asc" }],
  },
} satisfies Prisma.TransactionInclude;

export type ExpenseShareRow = Prisma.TransactionGetPayload<{
  include: typeof sharesInclude;
}>["shares"][number];

export function serializeExpenseShare(share: ExpenseShareRow) {
  return {
    id: share.id,
    friend: {
      id: share.friend.id,
      name: share.friend.name,
      avatarUrl: share.friend.avatarUrl,
    },
    amount: Number(share.amount),
    status: SHARE_STATUS_TO_API[share.status],
  };
}

/** The `include` that loads what `serializeSharedExpense` needs. */
export const sharedExpenseInclude = {
  owner: { select: personSelect },
  friend: { select: personSelect },
  transaction: { select: { installmentCurrent: true, installmentTotal: true } },
  settlements: { select: { type: true, date: true } },
} satisfies Prisma.SharedExpenseInclude;

type SharedExpenseRow = Prisma.SharedExpenseGetPayload<{
  include: typeof sharedExpenseInclude;
}>;

/** A share from the point of view of `userId`, who is one of its two people. */
export function serializeSharedExpense(row: SharedExpenseRow, userId: string) {
  const isOwner = row.ownerId === userId;
  const other = isOwner ? row.friend : row.owner;
  const income = row.settlements.find((t) => t.type === "INCOME");

  return {
    id: row.id,
    user: { id: other.id, name: other.name, avatarUrl: other.avatarUrl },
    description: row.description,
    date: row.date.toISOString().slice(0, 10),
    totalAmount: Number(row.totalAmount),
    amount: Number(row.amount),
    status: SHARE_STATUS_TO_API[row.status],
    installmentCurrent: row.transaction?.installmentCurrent ?? undefined,
    installmentTotal: row.transaction?.installmentTotal ?? undefined,
    paidOn: income?.date.toISOString().slice(0, 10),
    canUndo: row.status === "PAID" && (isOwner || row.settledBy === "FRIEND"),
    friendExpense: isOwner ? undefined : friendExpense(row),
  };
}

function friendExpense(row: SharedExpenseRow) {
  if (row.settledBy !== "OWNER") return undefined;
  if (row.settlements.some((t) => t.type === "EXPENSE")) {
    return "added" as const;
  }
  return row.expensePromptOpen
    ? ("suggested" as const)
    : ("dismissed" as const);
}

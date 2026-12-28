import type {
  Prisma,
  SharedExpense,
  Transaction,
  User,
} from "../../generated/prisma/client.ts";
import { SHARE_STATUS_TO_API } from "./schemas.ts";

/** Spread into a `Transaction` query's `include` to load what `serializeExpenseShare` needs. */
export const sharesInclude = {
  shares: {
    include: { friend: { select: { id: true, name: true, avatarUrl: true } } },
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

/** What shares refer to, looked up once for a whole set of them. */
interface Related {
  people: Map<string, Pick<User, "id" | "name" | "avatarUrl">>;
  /** By expense id, for the ones that are installments. */
  installments: Map<
    string,
    Pick<Transaction, "installmentCurrent" | "installmentTotal">
  >;
  /** The rows each payment created, by share id. */
  settlements: Map<string | null, Pick<Transaction, "type" | "date">[]>;
}

/** A share from the point of view of `userId`, who is one of its two people. */
export function serializeSharedExpense(
  row: SharedExpense,
  userId: string,
  related: Related,
) {
  const isOwner = row.ownerId === userId;
  const otherId = isOwner ? row.friendId : row.ownerId;
  const other = related.people.get(otherId);
  const installment = related.installments.get(row.transactionId ?? "");
  const settlements = related.settlements.get(row.id) ?? [];
  const income = settlements.find((t) => t.type === "INCOME");

  return {
    id: row.id,
    user: {
      id: otherId,
      name: other?.name ?? "",
      avatarUrl: other?.avatarUrl ?? null,
    },
    description: row.description,
    date: row.date.toISOString().slice(0, 10),
    totalAmount: Number(row.totalAmount),
    amount: Number(row.amount),
    status: SHARE_STATUS_TO_API[row.status],
    installmentCurrent: installment?.installmentCurrent ?? undefined,
    installmentTotal: installment?.installmentTotal ?? undefined,
    paidOn: income?.date.toISOString().slice(0, 10),
    canUndo: row.status === "PAID" && (isOwner || row.settledBy === "FRIEND"),
    friendExpense: isOwner ? undefined : friendExpense(row, settlements),
  };
}

function friendExpense(
  row: SharedExpense,
  settlements: Pick<Transaction, "type">[],
) {
  if (row.settledBy !== "OWNER") return undefined;
  if (settlements.some((t) => t.type === "EXPENSE")) return "added" as const;
  return row.expensePromptOpen
    ? ("suggested" as const)
    : ("dismissed" as const);
}

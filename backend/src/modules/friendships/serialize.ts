import type { Prisma } from "../../generated/prisma/client.ts";
import { STATUS_TO_API } from "./schemas.ts";

const userSelect = {
  id: true,
  name: true,
  email: true,
  avatarUrl: true,
  currency: true,
} as const;

/** The `include` every route needs to load what `serializeFriendship` reads. */
export const friendshipInclude = {
  requester: { select: userSelect },
  addressee: { select: userSelect },
} satisfies Prisma.FriendshipInclude;

type FriendshipWithUsers = Prisma.FriendshipGetPayload<{
  include: typeof friendshipInclude;
}>;

export function serializeFriendship(
  row: FriendshipWithUsers,
  userId: string,
  sharedEnvelopes: string[] = [],
) {
  const isSender = row.requesterId === userId;
  const other = isSender ? row.addressee : row.requester;

  return {
    id: row.id,
    status: STATUS_TO_API[row.status],
    direction: isSender ? ("sent" as const) : ("received" as const),
    user: {
      id: other.id,
      name: other.name,
      email: other.email,
      avatarUrl: other.avatarUrl,
    },
    sameCurrency: row.requester.currency === row.addressee.currency,
    sharedEnvelopes,
    createdAt: row.createdAt.toISOString(),
  };
}

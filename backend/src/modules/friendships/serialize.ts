import type { Friendship, User } from "../../generated/prisma/client.ts";
import { STATUS_TO_API } from "./schemas.ts";

type FriendshipWithUsers = Friendship & {
  requester: Pick<User, "id" | "name" | "email" | "avatarUrl">;
  addressee: Pick<User, "id" | "name" | "email" | "avatarUrl">;
};

export function serializeFriendship(row: FriendshipWithUsers, userId: string) {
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
    createdAt: row.createdAt.toISOString(),
  };
}

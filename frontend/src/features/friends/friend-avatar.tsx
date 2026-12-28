import type { FriendshipUser } from "@/lib/types";
import { getInitials } from "@/lib/utils";

/** Another person's picture, or their initials when they have none. Hidden from screen readers: their name is always written next to it. */
export function FriendAvatar({
  user,
}: {
  user: Pick<FriendshipUser, "name" | "avatarUrl">;
}) {
  return user.avatarUrl ? (
    // biome-ignore lint/performance/noImgElement: arbitrary Google avatar URL, not a known-ahead-of-time domain next/image could be configured for
    <img
      src={user.avatarUrl}
      alt=""
      className="size-9 rounded-full object-cover shrink-0"
    />
  ) : (
    <div
      aria-hidden="true"
      className="size-9 rounded-full bg-highlight/15 flex items-center justify-center shrink-0"
    >
      <span className="font-karantina text-xl leading-none text-highlight">
        {getInitials(user.name)}
      </span>
    </div>
  );
}

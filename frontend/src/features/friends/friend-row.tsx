import type { ReactNode } from "react";
import type { FriendshipUser } from "@/lib/types";
import { getInitials } from "@/lib/utils";

interface FriendRowProps {
  user: FriendshipUser;
  children?: ReactNode;
}

export function FriendRow({ user, children }: FriendRowProps) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      {user.avatarUrl ? (
        // biome-ignore lint/performance/noImgElement: arbitrary Google avatar URL, not a known-ahead-of-time domain next/image could be configured for
        <img
          src={user.avatarUrl}
          alt={user.name}
          className="size-9 rounded-full object-cover shrink-0"
        />
      ) : (
        <div className="size-9 rounded-full bg-highlight/15 flex items-center justify-center shrink-0">
          <span className="font-karantina text-xl leading-none text-highlight">
            {getInitials(user.name)}
          </span>
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className="font-karantina text-2xl tracking-wide uppercase truncate leading-tight">
          {user.name}
        </p>
        <p className="text-sm text-muted-foreground truncate">{user.email}</p>
      </div>
      {children && (
        <div className="flex items-center gap-1.5 shrink-0">{children}</div>
      )}
    </div>
  );
}

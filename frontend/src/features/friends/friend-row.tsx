import type { ReactNode } from "react";
import type { FriendshipUser } from "@/lib/types";
import { FriendAvatar } from "./friend-avatar";

interface FriendRowProps {
  user: FriendshipUser;
  children?: ReactNode;
}

export function FriendRow({ user, children }: FriendRowProps) {
  return (
    <div className="flex items-center gap-3 py-2.5">
      <FriendAvatar user={user} />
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

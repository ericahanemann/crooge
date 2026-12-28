import { FriendsSkeleton } from "@/features/friends/friends-skeleton";

export default function FriendsLoading() {
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="flex items-center justify-between px-7 py-5 border-b border-border shrink-0">
        <div className="h-12 w-48 bg-muted rounded animate-pulse" />
      </div>
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <FriendsSkeleton />
      </div>
    </div>
  );
}

/** Shaped like the friends list, the one card everybody has on this page. */
export function FriendsSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-3">
      <div className="h-7 w-40 bg-muted rounded animate-pulse" />
      <div className="h-14 bg-muted/50 rounded animate-pulse" />
      <div className="h-14 bg-muted/50 rounded animate-pulse" />
      <div className="h-14 bg-muted/50 rounded animate-pulse" />
    </div>
  );
}

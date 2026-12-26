export default function FriendsLoading() {
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="flex items-center justify-between px-7 py-7 border-b border-border shrink-0">
        <div className="h-12 w-48 bg-muted rounded animate-pulse" />
      </div>
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <div className="max-w-2xl mx-auto space-y-5">
          <div className="rounded-xl border border-border bg-card p-5 space-y-3">
            <div className="h-7 w-40 bg-muted rounded animate-pulse" />
            <div className="h-14 bg-muted/50 rounded animate-pulse" />
            <div className="h-14 bg-muted/50 rounded animate-pulse" />
            <div className="h-14 bg-muted/50 rounded animate-pulse" />
          </div>
        </div>
      </div>
    </div>
  );
}

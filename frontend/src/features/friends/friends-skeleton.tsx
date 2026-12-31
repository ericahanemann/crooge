import { Skeleton } from "@/components/ui/skeleton";

const ROWS = [0, 1, 2];

/**
 * Shaped like the page of someone who shares expenses: what they owe and are
 * owed, then the friends list. Each bar sits in a box as tall as the line of
 * text it stands for.
 */
export function FriendsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-xl border border-border bg-card p-5"
          >
            <div className="flex h-8 items-center justify-between">
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-5 w-20" />
            </div>
            <div className="mt-1">
              {ROWS.map((row) => (
                <div key={row} className="flex gap-3 py-2.5">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="flex-1">
                    <div className="flex h-8 items-center justify-between">
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                    <div className="flex h-10 items-center">
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex h-8 items-center justify-between mb-3">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-5 w-24" />
        </div>
        <Skeleton className="h-10 w-full rounded-lg mb-3" />
        {ROWS.map((row) => (
          <div key={row} className="flex items-center gap-3 py-2.5">
            <Skeleton className="size-9 shrink-0 rounded-full" />
            <div className="flex-1">
              <div className="flex h-[30px] items-center">
                <Skeleton className="h-4 w-40" />
              </div>
              <div className="flex h-5 items-center">
                <Skeleton className="h-3 w-48" />
              </div>
            </div>
            <Skeleton className="size-5" />
          </div>
        ))}
      </div>
    </div>
  );
}

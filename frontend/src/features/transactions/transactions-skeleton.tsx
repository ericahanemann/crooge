import { Skeleton } from "@/components/ui/skeleton";

const groups = [{ rows: 2 }, { rows: 2 }, { rows: 1 }];

/**
 * loading placeholder shown in a `Suspense` boundary while the transactions
 * list section fetches/formats its data. Each bar sits in a box as tall as the
 * line of text it stands for, so the header, the filters and every row are
 * exactly where the real ones will be
 */
export function TransactionsSkeleton() {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex h-8 items-center justify-between mb-4">
        <Skeleton className="h-5 w-32" />
        <Skeleton className="size-5" />
      </div>
      <div className="flex gap-2 mb-5">
        <Skeleton className="h-10 flex-1 rounded-lg" />
        <Skeleton className="h-11 w-[100px] rounded-lg" />
      </div>
      <div className="space-y-5">
        {groups.map((group, gi) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton structure
          <div key={gi}>
            <div className="flex h-5 items-center mb-2">
              <Skeleton className="h-3 w-40" />
            </div>
            <div className="space-y-1">
              {Array.from({ length: group.rows }).map((_, ri) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: static skeleton structure
                  key={ri}
                  className="flex items-center gap-3 py-1.5 sm:py-2.5 px-2"
                >
                  <Skeleton className="size-9 shrink-0 rounded-lg" />
                  <div className="flex-1">
                    <div className="flex h-7 sm:h-8 items-center">
                      <Skeleton className="h-4 w-1/2" />
                    </div>
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3 w-1/3" />
                    </div>
                  </div>
                  <Skeleton className="h-4 w-16" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

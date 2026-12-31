import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** loading placeholder with the exact size of `CreditCardSection`: each bar sits in a box as tall as the line of text it stands for. */
export function CreditCardSectionSkeleton() {
  return (
    <div className="bg-card border border-border rounded-xl p-5">
      <div className="flex flex-col md:flex-row gap-7">
        <div className="w-full aspect-[1.587] md:hidden rounded-xl overflow-hidden">
          <Skeleton className="w-full h-full rounded-xl" />
        </div>
        <div
          className="hidden md:block w-36 shrink-0 rounded-xl overflow-hidden"
          style={{ aspectRatio: "0.63" }}
        >
          <Skeleton className="w-full h-full rounded-xl" />
        </div>
        <div className="flex-1 flex flex-col md:justify-between">
          <div>
            {[0, 1, 2, 3].map((i) => (
              <div key={i}>
                <div className="py-3">
                  {/* The first line is the bill's amount, in larger text. */}
                  <div
                    className={cn(
                      "flex items-center justify-between",
                      // Two lines on a phone, where the label shares the row
                      // with the bill's status.
                      i === 0 ? "h-[53px] sm:h-9" : "h-6",
                    )}
                  >
                    <Skeleton className="h-3 w-24" />
                    <Skeleton className={i === 0 ? "h-6 w-32" : "h-4 w-20"} />
                  </div>
                </div>
                {i < 3 && <div className="h-px bg-border" />}
              </div>
            ))}
          </div>
          <div className="flex h-8 items-center justify-end">
            <Skeleton className="h-5 w-28" />
          </div>
        </div>
      </div>
    </div>
  );
}

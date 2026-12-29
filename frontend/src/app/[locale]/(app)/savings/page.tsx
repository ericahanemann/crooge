import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { EnvelopeDetails } from "@/features/savings/envelope-details";
import { parseEntriesPageSize } from "@/features/savings/pagination";
import { SavingsOverview } from "@/features/savings/savings-overview";
import {
  EnvelopeSkeleton,
  SavingsSkeleton,
} from "@/features/savings/savings-skeleton";
import { PageHeader } from "@/features/shell/page-header";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("savings");

interface SavingsPageProps {
  searchParams: Promise<{ envelope?: string; entries?: string }>;
}

/** Every envelope, or the one picked with `?envelope=`. */
export default async function SavingsPage({ searchParams }: SavingsPageProps) {
  const [{ envelope, entries }, t] = await Promise.all([
    searchParams,
    getTranslations("savings"),
  ]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        {/* Keyed, so that going from one view to the other shows the skeleton instead of the old view. */}
        <Suspense
          key={envelope ?? "all"}
          fallback={envelope ? <EnvelopeSkeleton /> : <SavingsSkeleton />}
        >
          {envelope ? (
            <EnvelopeDetails
              id={envelope}
              entriesPageSize={parseEntriesPageSize(entries)}
            />
          ) : (
            <SavingsOverview />
          )}
        </Suspense>
      </div>
    </div>
  );
}

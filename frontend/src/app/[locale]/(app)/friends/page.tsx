import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { FriendsSections } from "@/features/friends/friends-sections";
import { FriendsSkeleton } from "@/features/friends/friends-skeleton";
import { parsePaidPageSize } from "@/features/shared-expenses/pagination";
import { PageHeader } from "@/features/shell/page-header";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("friends");

interface FriendsPageProps {
  searchParams: Promise<{ paid?: string }>;
}

export default async function FriendsPage({ searchParams }: FriendsPageProps) {
  const [{ paid }, t] = await Promise.all([
    searchParams,
    getTranslations("friends"),
  ]);

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <Suspense fallback={<FriendsSkeleton />}>
          <FriendsSections paidPageSize={parsePaidPageSize(paid)} />
        </Suspense>
      </div>
    </div>
  );
}

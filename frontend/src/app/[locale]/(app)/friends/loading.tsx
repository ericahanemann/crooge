import { useTranslations } from "next-intl";
import { FriendsSkeleton } from "@/features/friends/friends-skeleton";
import { PageHeader } from "@/features/shell/page-header";

export default function FriendsLoading() {
  const t = useTranslations("friends");
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <FriendsSkeleton />
      </div>
    </div>
  );
}

import { getTranslations } from "next-intl/server";
import { FriendsCard } from "@/features/friends/friends-card";
import { PendingRequestsCard } from "@/features/friends/pending-requests-card";
import { getFriendships } from "@/features/friends/queries";
import { PageHeader } from "@/features/shell/page-header";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("friends");

export default async function FriendsPage() {
  const [friendships, t] = await Promise.all([
    getFriendships(),
    getTranslations("friends"),
  ]);

  const pending = friendships.filter((f) => f.status === "pending");
  const accepted = friendships.filter((f) => f.status === "accepted");

  const incoming = pending.filter((f) => f.direction === "received");
  const sent = pending.filter((f) => f.direction === "sent");

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <div className="max-w-2xl mx-auto space-y-5">
          <PendingRequestsCard incoming={incoming} sent={sent} />
          <FriendsCard friends={accepted} />
        </div>
      </div>
    </div>
  );
}

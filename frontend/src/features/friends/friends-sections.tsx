import { EnvelopeInvitesCard } from "@/features/savings/envelope-invites-card";
import { getEnvelopeInvites } from "@/features/savings/queries";
import { getSharedExpenses } from "@/features/shared-expenses/queries";
import { SharedExpensesCard } from "@/features/shared-expenses/shared-expenses-card";
import { FriendsCard } from "./friends-card";
import { PendingRequestsCard } from "./pending-requests-card";
import { getFriendships } from "./queries";

/**
 * Everything below the Friends page's header. One section behind one
 * `<Suspense>` rather than one each: whether the first two cards show up at
 * all depends on their data, so streaming them apart would make the friends
 * list jump down the page as they came in.
 *
 * Someone who has never shared an expense doesn't see the shared expenses
 * at all, rather than two empty cards.
 */
export async function FriendsSections({
  paidPageSize,
}: {
  paidPageSize: number;
}) {
  const [friendships, { balances, owedByMe, owedToMe }, envelopeInvites] =
    await Promise.all([
      getFriendships(),
      getSharedExpenses(paidPageSize),
      getEnvelopeInvites(),
    ]);

  const pending = friendships.filter((f) => f.status === "pending");
  const accepted = friendships.filter((f) => f.status === "accepted");
  const hasShares = [
    ...Object.values(owedByMe),
    ...Object.values(owedToMe),
  ].some((list) => list.total > 0);

  return (
    <div className="space-y-5">
      <PendingRequestsCard
        incoming={pending.filter((f) => f.direction === "received")}
        sent={pending.filter((f) => f.direction === "sent")}
      />
      <EnvelopeInvitesCard invites={envelopeInvites} />
      {hasShares && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SharedExpensesCard
            direction="owedByMe"
            balances={balances}
            {...owedByMe}
          />
          <SharedExpensesCard
            direction="owedToMe"
            balances={balances}
            {...owedToMe}
          />
        </div>
      )}
      <FriendsCard
        friends={accepted}
        unpaidCounts={Object.fromEntries(
          balances.map((b) => [b.user.id, b.unpaidCount]),
        )}
      />
    </div>
  );
}

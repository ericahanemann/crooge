import {
  getSharedExpenseBalances,
  getSharedExpenses,
} from "@/features/shared-expenses/queries";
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
  const [
    friendships,
    balances,
    dueByMe,
    upcomingByMe,
    paidByMe,
    dueToMe,
    upcomingToMe,
    paidToMe,
    declinedToMe,
  ] = await Promise.all([
    getFriendships(),
    getSharedExpenseBalances(),
    getSharedExpenses("owed_by_me", "due"),
    getSharedExpenses("owed_by_me", "upcoming"),
    getSharedExpenses("owed_by_me", "paid", paidPageSize),
    getSharedExpenses("owed_to_me", "due"),
    getSharedExpenses("owed_to_me", "upcoming"),
    getSharedExpenses("owed_to_me", "paid", paidPageSize),
    getSharedExpenses("owed_to_me", "declined"),
  ]);

  const pending = friendships.filter((f) => f.status === "pending");
  const accepted = friendships.filter((f) => f.status === "accepted");
  const hasShares = [
    dueByMe,
    upcomingByMe,
    paidByMe,
    dueToMe,
    upcomingToMe,
    paidToMe,
    declinedToMe,
  ].some((page) => page.total > 0);

  return (
    <div className="space-y-5">
      <PendingRequestsCard
        incoming={pending.filter((f) => f.direction === "received")}
        sent={pending.filter((f) => f.direction === "sent")}
      />
      {hasShares && (
        <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-5">
          <SharedExpensesCard
            direction="owed_by_me"
            balances={balances}
            due={dueByMe}
            upcoming={upcomingByMe}
            paid={paidByMe}
          />
          <SharedExpensesCard
            direction="owed_to_me"
            balances={balances}
            due={dueToMe}
            upcoming={upcomingToMe}
            paid={paidToMe}
            declined={declinedToMe}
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

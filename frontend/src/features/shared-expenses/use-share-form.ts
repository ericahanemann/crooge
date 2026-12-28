"use client";

import { useState, useTransition } from "react";
import { listFriendsAction } from "@/features/friends/actions";
import { attempt } from "@/lib/attempt";
import { MAX_SHARES_PER_EXPENSE } from "@/lib/limits";
import type {
  ExpenseShare,
  Friendship,
  SharedExpensePerson,
  ShareInput,
} from "@/lib/types";
import { parseAmountInput } from "@/lib/utils";
import { centsToInput, equalShare, toCents } from "./share-math";

/** Someone who can be picked, or who already has a share. */
export interface SharePerson {
  user: SharedExpensePerson;
  /** Their current share, when editing an expense. */
  share?: ExpenseShare;
  selected: boolean;
  /** The value of their amount field. */
  amount: string;
  /** Why the amount can't be typed. Someone without a share can't be picked either. */
  blocked?: "paid" | "currency" | "not_friends";
}

/** What stops the shares from being submitted. Each has a message under `sharedExpenses.form`. */
export type ShareProblem = "errorTooMany" | "errorAmount" | "errorExceeds";

interface ShareFormOptions {
  /** The expense's amount, `NaN` or 0 while it isn't filled in. */
  total: number;
  /** The shares of the expense being edited. Only read on the first render. */
  initialShares?: ExpenseShare[];
  /** Cents of slack per share. Each share of an installment is rounded on its own, so together they may exceed it by that much. */
  slackPerShare?: number;
}

export type ShareForm = ReturnType<typeof useShareForm>;

/**
 * State of the "share with friends" section of the expense dialogs,
 * rendered by `ShareFields`. Picking someone is what shares the expense:
 * there's no separate switch.
 *
 * Until the user types an amount, everyone's is an equal split that follows
 * the expense's total and the people picked. Typing one freezes them all at
 * what they show, and `splitEqually` goes back.
 *
 * Belongs in a component that mounts when its dialog opens, which is what
 * resets it.
 */
export function useShareForm({
  total,
  initialShares = [],
  slackPerShare = 0,
}: ShareFormOptions) {
  const [open, setOpenState] = useState(false);
  /** `null` until the section is first opened: most expenses aren't shared, so most dialogs never need it. */
  const [friends, setFriends] = useState<Friendship[] | null>(null);
  const [loading, startLoading] = useTransition();
  const [selected, setSelected] = useState(() =>
    initialShares.map((share) => share.friend.id),
  );
  /** `null` while the split is equal. */
  const [typed, setTyped] = useState<Record<string, string> | null>(() =>
    initialShares.length > 0
      ? Object.fromEntries(
          initialShares.map((share) => [
            share.friend.id,
            share.amount.toFixed(2),
          ]),
        )
      : null,
  );
  const [attempted, setAttempted] = useState(false);

  function loadFriends() {
    startLoading(async () =>
      setFriends(await attempt(listFriendsAction(), null)),
    );
  }

  function setOpen(next: boolean) {
    setOpenState(next);
    if (next && !friends && !loading) loadFriends();
  }

  const people = listPeople(friends, initialShares);
  const isSelected = (id: string) => selected.includes(id);
  const picked = people.filter((person) => isSelected(person.user.id));

  const totalCents = toCents(total);
  const fixedCents = picked
    .filter((p) => p.blocked && p.share?.status !== "declined")
    .reduce((sum, p) => sum + toCents(p.share?.amount ?? 0), 0);
  const equal = equalShare(
    totalCents,
    fixedCents,
    picked.filter((p) => !p.blocked).length,
  );
  const amountOf = ({ user, share, blocked }: (typeof people)[number]) => {
    if (blocked && share) return share.amount.toFixed(2);
    if (typed) return typed[user.id] ?? "";
    return equal > 0 ? centsToInput(equal) : "";
  };

  const entries = picked.map((person) => ({
    ...person,
    cents: toCents(parseAmountInput(amountOf(person))),
  }));
  const owedCents = entries
    // Nobody owes a declined share, unless this is about to send it again.
    .filter(
      ({ share, cents }) =>
        cents > 0 &&
        (share?.status !== "declined" || cents !== toCents(share.amount)),
    )
    .reduce((sum, { cents }) => sum + cents, 0);

  /** What to send. Paid shares are left out: they can't change, and aren't dropped for being missing. */
  const values: ShareInput[] = entries
    .filter((entry) => entry.blocked !== "paid")
    .map(({ user, cents }) => ({ friendId: user.id, amount: cents / 100 }));

  const exceeds =
    totalCents > 0 && owedCents > totalCents + slackPerShare * entries.length;
  // With no total yet there's nothing to split, and that field already has
  // an error of its own.
  const missesAmount =
    (totalCents > 0 || typed !== null) &&
    entries.some((entry) => !entry.blocked && !(entry.cents > 0));
  const problem: ShareProblem | null =
    entries.length > MAX_SHARES_PER_EXPENSE
      ? "errorTooMany"
      : missesAmount
        ? "errorAmount"
        : exceeds
          ? "errorExceeds"
          : null;

  return {
    open,
    setOpen,
    loadFriends,
    /** `loading` the friends, `failed` to, or `ready`. */
    status: friends
      ? ("ready" as const)
      : loading
        ? ("loading" as const)
        : ("failed" as const),
    people: people.map(
      (person): SharePerson => ({
        ...person,
        selected: isSelected(person.user.id),
        amount: amountOf(person),
      }),
    ),
    values,
    /** Whether `values` differs from the shares the expense already has. */
    changed: !isSameAsUnpaid(values, initialShares),
    owed: owedCents / 100,
    /** What's left for the user, in currency units. `null` while there's no total to split. */
    ownPart: totalCents > 0 ? Math.max(totalCents - owedCents, 0) / 100 : null,
    exceeds,
    isEqual: typed === null,
    /** Only after a submit was attempted, so nobody is told off while still typing. */
    problem: attempted ? problem : null,
    toggle(id: string) {
      const next = isSelected(id)
        ? selected.filter((other) => other !== id)
        : [...selected, id];
      setSelected(next);
      if (next.length === 0) setTyped(null);
    },
    setAmount(id: string, amount: string) {
      setTyped({
        ...Object.fromEntries(picked.map((p) => [p.user.id, amountOf(p)])),
        [id]: amount,
      });
    },
    splitEqually: () => setTyped(null),
    /** Whether this can be submitted. Opens the section when it can't, so the reason is visible. */
    validate(): boolean {
      setAttempted(true);
      if (problem) setOpen(true);
      return problem === null;
    },
    /** "Keep adding": the same people, but the amounts were for the expense just added. */
    startNext() {
      setTyped(null);
      setAttempted(false);
    },
  };
}

type Person = Pick<SharePerson, "user" | "share" | "blocked">;

/** Every friend, plus whoever has a share without being one: removing a friend keeps the shares there were. */
function listPeople(
  friends: Friendship[] | null,
  shares: ExpenseShare[],
): Person[] {
  const shareOf = new Map(shares.map((share) => [share.friend.id, share]));
  const friendIds = new Set(friends?.map((f) => f.user.id));

  const fromFriends = (friends ?? []).map(({ user, sameCurrency }): Person => {
    const share = shareOf.get(user.id);
    if (share?.status === "paid") return { user, share, blocked: "paid" };
    return { user, share, blocked: sameCurrency ? undefined : "currency" };
  });
  const fromShares = shares
    .filter((share) => !friendIds.has(share.friend.id))
    .map((share): Person => {
      if (share.status === "paid") {
        return { user: share.friend, share, blocked: "paid" };
      }
      // Until the friends are loaded, there's no telling.
      const blocked = friends ? "not_friends" : undefined;
      return { user: share.friend, share, blocked };
    });

  return [...fromFriends, ...fromShares].sort((a, b) =>
    a.user.name.localeCompare(b.user.name),
  );
}

function isSameAsUnpaid(values: ShareInput[], shares: ExpenseShare[]) {
  const unpaid = shares.filter((share) => share.status !== "paid");
  return (
    values.length === unpaid.length &&
    unpaid.every((share) =>
      values.some(
        (value) =>
          value.friendId === share.friend.id &&
          toCents(value.amount) === toCents(share.amount),
      ),
    )
  );
}

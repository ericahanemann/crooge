"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { listFriendsAction } from "@/features/friends/actions";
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

interface ShareFormOptions {
  /** Whether the dialog is open: friends are loaded each time it opens. */
  open: boolean;
  /** The expense's amount, `NaN` or 0 while it isn't filled in. */
  total: number;
  /** Cents of slack per share. Each share of an installment is rounded on its own, so together they may exceed it by that much. */
  slackPerShare?: number;
}

export type ShareForm = ReturnType<typeof useShareForm>;

/**
 * State of the "share with friends" part of the expense dialogs, rendered
 * by `ShareFields`.
 *
 * Until the user types an amount, everyone's is an equal split that follows
 * the expense's total and the people picked. Typing one freezes them all at
 * what they show, and `splitEqually` goes back.
 *
 * When editing, call `load` with the expense's current shares. `touched`
 * then says whether anything about them was changed, so that saving another
 * field doesn't have to send them.
 */
export function useShareForm({
  open,
  total,
  slackPerShare = 0,
}: ShareFormOptions) {
  const t = useTranslations("sharedExpenses.form");
  const [friends, setFriends] = useState<Friendship[]>([]);
  const [existing, setExisting] = useState<ExpenseShare[]>([]);
  const [enabled, setEnabledState] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  /** `null` while the split is equal. */
  const [typed, setTyped] = useState<Record<string, string> | null>(null);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    listFriendsAction().then(setFriends);
  }, [open]);

  const load = useCallback((shares: ExpenseShare[]) => {
    setExisting(shares);
    setEnabledState(shares.length > 0);
    setSelected(shares.map((share) => share.friend.id));
    setTyped(
      shares.length > 0
        ? Object.fromEntries(
            shares.map((share) => [share.friend.id, share.amount.toFixed(2)]),
          )
        : null,
    );
    setTouched(false);
    setError(null);
  }, []);

  const shareOf = new Map(existing.map((share) => [share.friend.id, share]));
  const friendIds = new Set(friends.map((f) => f.user.id));
  const candidates: Omit<SharePerson, "selected" | "amount">[] = [
    ...friends.map((f) => {
      const share = shareOf.get(f.user.id);
      return {
        user: f.user,
        share,
        blocked:
          share?.status === "paid"
            ? ("paid" as const)
            : f.sameCurrency
              ? undefined
              : ("currency" as const),
      };
    }),
    // Removing a friend keeps the shares there were.
    ...existing
      .filter((share) => !friendIds.has(share.friend.id))
      .map((share) => ({
        user: share.friend,
        share,
        blocked:
          share.status === "paid"
            ? ("paid" as const)
            : ("not_friends" as const),
      })),
  ].sort((a, b) => a.user.name.localeCompare(b.user.name));

  const totalCents = toCents(total);
  const isSelected = (id: string) => selected.includes(id);
  /** Nobody owes a declined share, unless this is about to send it again. */
  const isOwed = (share: ExpenseShare | undefined, cents: number) =>
    share?.status !== "declined" || cents !== toCents(share.amount);

  const picked = candidates.filter((c) => isSelected(c.user.id));
  const fixedCents = picked
    .filter((c) => c.blocked && c.share?.status !== "declined")
    .reduce((sum, c) => sum + toCents(c.share?.amount ?? 0), 0);
  const equal = equalShare(
    totalCents,
    fixedCents,
    picked.filter((c) => !c.blocked).length,
  );

  const people: SharePerson[] = candidates.map((candidate) => {
    const { user, share, blocked } = candidate;
    const amount =
      blocked && share
        ? share.amount.toFixed(2)
        : typed
          ? (typed[user.id] ?? "")
          : equal > 0
            ? centsToInput(equal)
            : "";
    return { ...candidate, selected: isSelected(user.id), amount };
  });

  const amounts = people
    .filter((person) => person.selected)
    .map((person) => ({
      person,
      cents: toCents(parseAmountInput(person.amount)),
    }));
  const owedCents = amounts
    .filter(({ person, cents }) => cents > 0 && isOwed(person.share, cents))
    .reduce((sum, { cents }) => sum + cents, 0);
  const exceeds =
    totalCents > 0 && owedCents > totalCents + slackPerShare * amounts.length;

  function change(update: () => void) {
    update();
    setTouched(true);
    setError(null);
  }

  /** Whether the shares can be submitted. Shows the reason when they can't. */
  function validate(): boolean {
    const toSettle = amounts.filter(({ person }) => !person.blocked);
    let next: string | null = null;
    if (enabled && amounts.length === 0) next = t("errorNobody");
    else if (enabled && amounts.length > MAX_SHARES_PER_EXPENSE) {
      next = t("errorTooMany", { max: MAX_SHARES_PER_EXPENSE });
    } else if (
      enabled &&
      // With no total yet there's nothing to split, and that field already
      // has an error of its own.
      (totalCents > 0 || typed) &&
      toSettle.some(({ cents }) => !(cents > 0))
    ) {
      next = t("errorAmount");
    } else if (enabled && exceeds) next = t("errorExceeds");
    setError(next);
    return next === null;
  }

  return {
    people,
    enabled,
    error,
    touched,
    isEqual: typed === null,
    /** What's left for the user, in currency units. `null` while there's no total to split. */
    ownPart: totalCents > 0 ? Math.max(totalCents - owedCents, 0) / 100 : null,
    exceeds,
    /** Someone already paid, so sharing can't be turned off anymore. */
    locked: existing.some((share) => share.status === "paid"),
    /** What to send. Paid shares are left out: they can't change, and aren't dropped for being missing. */
    values: (enabled ? amounts : [])
      .filter(({ person }) => person.blocked !== "paid")
      .map(
        ({ person, cents }): ShareInput => ({
          friendId: person.user.id,
          amount: cents / 100,
        }),
      ),
    setEnabled: (next: boolean) => change(() => setEnabledState(next)),
    toggle: (id: string) =>
      change(() => {
        const next = isSelected(id)
          ? selected.filter((other) => other !== id)
          : [...selected, id];
        setSelected(next);
        if (next.length === 0) setTyped(null);
      }),
    setAmount: (id: string, amount: string) =>
      change(() =>
        setTyped({
          ...Object.fromEntries(
            people
              .filter((person) => person.selected)
              .map((person) => [person.user.id, person.amount]),
          ),
          [id]: amount,
        }),
      ),
    splitEqually: () => change(() => setTyped(null)),
    validate,
    load,
  };
}

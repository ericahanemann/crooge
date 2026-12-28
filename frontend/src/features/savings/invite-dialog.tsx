"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState, useTransition } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { listFriendsAction } from "@/features/friends/actions";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { Link, useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { Envelope, Friendship } from "@/lib/types";
import { inviteFriendsAction } from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";

interface InviteDialogProps {
  envelope: Envelope;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Picks the friends to save together with. */
export function InviteDialog({
  envelope,
  open,
  onOpenChange,
}: InviteDialogProps) {
  const t = useTranslations("savings.share");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t("title")}</DialogTitle>
        <InviteForm envelope={envelope} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, which is what resets it and loads the friends. */
function InviteForm({
  envelope,
  onClose,
}: {
  envelope: Envelope;
  onClose: () => void;
}) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const router = useRouter();
  /** Undefined while loading, null if they couldn't be. */
  const [friends, setFriends] = useState<Friendship[] | null>();
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<EnvelopeErrorCode | null>(null);
  const [submitting, startSubmitting] = useTransition();

  useEffect(() => {
    attempt(listFriendsAction(), null).then(setFriends);
  }, []);

  const { members = [], invites = [] } = envelope.shared ?? {};
  function blockedBy(friend: Friendship) {
    const isFriend = ({ user }: { user: { id: string } }) =>
      user.id === friend.user.id;
    if (members.some(isFriend)) return t("share.alreadyIn");
    if (invites.some(isFriend)) return t("share.waiting");
    if (!friend.sameCurrency) return t("share.otherCurrency");
    return undefined;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    startSubmitting(async () => {
      setError(null);
      const result = await attempt(
        inviteFriendsAction(envelope.id, picked),
        FAILED_REQUEST,
      );
      // In one transition, so the dialog closes once the page is up to date.
      startSubmitting(() => {
        if (!result.ok) {
          setError(result.code);
          return;
        }
        router.refresh();
        onClose();
      });
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <p className="font-sans text-sm text-muted-foreground">
        {t("share.description")}
      </p>

      {friends === undefined ? (
        <div
          role="status"
          aria-label={t("share.loading")}
          className="flex flex-col gap-2"
        >
          <div className="h-11 rounded bg-muted animate-pulse" />
          <div className="h-11 rounded bg-muted animate-pulse" />
        </div>
      ) : friends === null ? (
        <p role="alert" className="font-sans text-sm text-destructive">
          {t("share.loadFailed")}
        </p>
      ) : friends.length === 0 ? (
        <p className="font-sans text-sm text-muted-foreground">
          {t("share.noFriends")}{" "}
          <Link href="/friends" className="text-foreground underline">
            {t("share.addFriend")}
          </Link>
        </p>
      ) : (
        <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto">
          {friends.map((friend) => (
            <FriendOption
              key={friend.id}
              friend={friend}
              blocked={blockedBy(friend)}
              checked={picked.includes(friend.user.id)}
              onToggle={() =>
                setPicked((ids) =>
                  ids.includes(friend.user.id)
                    ? ids.filter((id) => id !== friend.user.id)
                    : [...ids, friend.user.id],
                )
              }
            />
          ))}
        </ul>
      )}

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {t(`errors.${error}`)}
        </p>
      )}

      <div className="flex justify-end gap-3">
        <DialogSecondaryButton onClick={onClose}>
          {tc("cancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton
          type="submit"
          disabled={submitting || picked.length === 0}
        >
          {t("share.invite")}
        </DialogPrimaryButton>
      </div>
    </form>
  );
}

function FriendOption({
  friend: { user },
  blocked,
  checked,
  onToggle,
}: {
  friend: Friendship;
  /** Why they can't be picked. */
  blocked?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <li className="flex min-h-11 items-center gap-2.5 pl-1">
      <Checkbox
        id={id}
        // Only the name: the label also holds the reason.
        aria-labelledby={`${id}-name`}
        checked={checked}
        disabled={blocked !== undefined}
        onCheckedChange={onToggle}
      />
      <label
        htmlFor={id}
        className="flex min-w-0 flex-1 items-center gap-2.5 cursor-pointer"
      >
        <FriendAvatar user={user} />
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} className="block truncate font-sans text-sm">
            {user.name}
          </span>
          {blocked && (
            <span className="block font-sans text-xs text-muted-foreground">
              {blocked}
            </span>
          )}
        </span>
      </label>
    </li>
  );
}

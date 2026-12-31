"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { loadConfirmDialog } from "@/components/load-confirm-dialog";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { useRouter } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import type { SharedEnvelope, SharedExpensePerson } from "@/lib/types";
import {
  dropInviteAction,
  type EnvelopeActionResult,
  removeMemberAction,
} from "./actions";

/** Someone to take out of the envelope, and how. */
interface Removal {
  person: SharedExpensePerson;
  kind: "member" | "invite";
  action: () => Promise<EnvelopeActionResult>;
}

/** Who shares the envelope and how much each has in it. The manager can remove people and cancel invitations here. */
export function MembersList({
  envelopeId,
  shared,
}: {
  envelopeId: string;
  shared: SharedEnvelope;
}) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();
  // Outlives `open`, so the dialog keeps its content while its close
  // animation plays.
  const [removal, setRemoval] = useState<Removal | null>(null);
  const { Dialog, dialogProps, show, preload } = useLazyDialog(
    loadConfirmDialog,
    { whenIdle: true },
  );

  const removeButton = (next: Removal) => (
    <button
      type="button"
      aria-label={t(
        next.kind === "member" ? "share.remove" : "share.cancelInvite",
        { name: next.person.name },
      )}
      onClick={() => {
        setRemoval(next);
        show();
      }}
      onPointerEnter={preload}
      onFocus={preload}
      className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
    >
      <X size={14} strokeWidth={1.5} />
    </button>
  );

  return (
    <>
      <ul className="flex flex-col gap-1">
        {shared.members.map(({ user: person, isMe, isManager, total }) => (
          <li key={person.id} className="flex min-h-11 items-center gap-3">
            <FriendAvatar user={person} />
            <div className="min-w-0 flex-1 font-sans">
              <p className="truncate text-sm font-semibold">
                {isMe ? t("share.you") : person.name}
              </p>
              {isManager && (
                <p className="text-xs text-muted-foreground">
                  {t("share.manager")}
                </p>
              )}
            </div>
            <p className="shrink-0 font-sans text-sm font-semibold">
              {fmtCurrency(total, currency)}
            </p>
            {shared.isManager &&
              // Keeps the amounts lined up with the rows that have a button.
              (isMe ? (
                <span className="size-6" />
              ) : (
                removeButton({
                  person,
                  kind: "member",
                  action: () => removeMemberAction(envelopeId, person.id),
                })
              ))}
          </li>
        ))}
        {shared.invites.map(({ id, user: person }) => (
          <li key={id} className="flex min-h-11 items-center gap-3">
            <span className="opacity-50">
              <FriendAvatar user={person} />
            </span>
            <p className="min-w-0 flex-1 truncate font-sans text-sm text-muted-foreground">
              {person.name}
            </p>
            <p className="shrink-0 font-sans text-xs text-muted-foreground">
              {t("share.waiting")}
            </p>
            {shared.isManager &&
              removeButton({
                person,
                kind: "invite",
                action: () => dropInviteAction(id),
              })}
          </li>
        ))}
      </ul>

      {removal && Dialog && (
        <Dialog
          {...dialogProps}
          title={t(
            removal.kind === "member"
              ? "share.removeTitle"
              : "share.cancelInviteTitle",
          )}
          description={t(
            removal.kind === "member"
              ? "share.removeDescription"
              : "share.cancelInviteDescription",
            { name: removal.person.name },
          )}
          confirmLabel={t(
            removal.kind === "member"
              ? "share.removeConfirm"
              : "share.cancelInviteConfirm",
          )}
          // "Cancel" would read as the invitation being cancelled.
          cancelLabel={
            removal.kind === "member" ? tc("cancel") : t("share.keepInvite")
          }
          onConfirm={async () => {
            const result = await removal.action();
            if (!result.ok) {
              return { ok: false, message: t(`errors.${result.code}`) };
            }
            router.refresh();
            return { ok: true };
          }}
        />
      )}
    </>
  );
}

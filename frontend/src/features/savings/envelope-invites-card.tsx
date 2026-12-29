"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { ShareAction } from "@/features/shared-expenses/shared-expense-row";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { EnvelopeInvite } from "@/lib/types";
import { dropInviteAction } from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { loadEnvelopeForm } from "./lazy-dialogs";

/** Invitations to save together. On the Friends page, where the menu's badge leads, and on the savings page, where they'd look for it. */
export function EnvelopeInvitesCard({
  invites,
}: {
  invites: EnvelopeInvite[];
}) {
  const t = useTranslations("savings");
  if (invites.length === 0) return null;
  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-karantina text-2xl tracking-wide uppercase">
        {t("invites.title")}
      </h2>
      <ul>
        {invites.map((invite) => (
          <InviteRow key={invite.id} invite={invite} />
        ))}
      </ul>
    </section>
  );
}

function InviteRow({ invite }: { invite: EnvelopeInvite }) {
  const t = useTranslations("savings");
  const router = useRouter();
  const { Dialog, dialogProps, show, preload, loading } =
    useLazyDialog(loadEnvelopeForm);
  const [error, setError] = useState<EnvelopeErrorCode | null>(null);
  const [pending, startTransition] = useTransition();

  function decline() {
    startTransition(async () => {
      setError(null);
      const result = await attempt(dropInviteAction(invite.id), FAILED_REQUEST);
      startTransition(() => {
        // Refused, it's most likely gone already: the refresh shows it.
        if (!result.ok) setError(result.code);
        if (result.ok || result.code !== "unknown") router.refresh();
      });
    });
  }

  return (
    <li className="flex gap-3 py-2.5">
      <FriendAvatar user={invite.invitedBy} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-karantina text-2xl leading-tight tracking-wide uppercase">
          {invite.name}
        </p>
        <p className="font-sans text-sm text-muted-foreground">
          {t("invites.from", { name: invite.invitedBy.name })}
        </p>
        <div className="mt-1 flex flex-wrap gap-x-4">
          <ShareAction
            primary
            disabled={loading}
            onClick={show}
            onPointerEnter={preload}
            onFocus={preload}
          >
            {t("invites.accept")}
          </ShareAction>
          <ShareAction disabled={pending} onClick={decline}>
            {t("invites.decline")}
          </ShareAction>
        </div>
        {error && (
          <p role="alert" className="text-xs text-destructive">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>
      {Dialog && <Dialog invite={invite} {...dialogProps} />}
    </li>
  );
}

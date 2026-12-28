"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { Friendship } from "@/lib/types";
import { acceptFriendRequestAction, deleteFriendshipAction } from "./actions";
import { FriendRow } from "./friend-row";

interface PendingRequestsCardProps {
  incoming: Friendship[];
  sent: Friendship[];
}

export function PendingRequestsCard({
  incoming,
  sent,
}: PendingRequestsCardProps) {
  const t = useTranslations("friends");
  if (incoming.length === 0 && sent.length === 0) return null;

  const hasBoth = incoming.length > 0 && sent.length > 0;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h2 className="font-karantina text-2xl tracking-wide uppercase mb-3">
        {t("pendingRequests")}
      </h2>

      {incoming.length > 0 && (
        <div>
          {hasBoth && (
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              {t("incoming")}
            </p>
          )}
          {incoming.map((f) => (
            <RequestRow key={f.id} request={f} removeLabel={t("decline")} />
          ))}
        </div>
      )}

      {sent.length > 0 && (
        <div className={incoming.length > 0 ? "mt-3" : ""}>
          {hasBoth && (
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">
              {t("sent")}
            </p>
          )}
          {sent.map((f) => (
            <RequestRow key={f.id} request={f} removeLabel={t("cancel")} />
          ))}
        </div>
      )}
    </div>
  );
}

/** One request, received (accept or decline) or sent (cancel). */
function RequestRow({
  request,
  removeLabel,
}: {
  request: Friendship;
  removeLabel: string;
}) {
  const t = useTranslations("friends");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = (action: typeof acceptFriendRequestAction) => () =>
    startTransition(async () => {
      setFailed(false);
      const result = await attempt(action(request.id), null);
      // In one transition, so the buttons stay disabled until the row moves
      // or goes away.
      startTransition(() => {
        setFailed(!result?.ok);
        // Refused by the backend, the request is most likely gone (the other
        // person cancelled it). `null` means there was no answer at all, and
        // refreshing without a connection would leave the page.
        if (result) router.refresh();
      });
    });

  return (
    <div>
      <FriendRow user={request.user}>
        {request.direction === "received" ? (
          <button
            type="button"
            disabled={pending}
            onClick={run(acceptFriendRequestAction)}
            aria-label={t("accept")}
            className="p-1.5 rounded-md text-highlight hover:bg-highlight/10 transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50"
          >
            <Check size={18} strokeWidth={2} />
          </button>
        ) : (
          <span className="text-xs text-muted-foreground font-sans uppercase tracking-wider">
            {t("pending")}
          </span>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={run(deleteFriendshipAction)}
          aria-label={removeLabel}
          className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50"
        >
          <X size={18} strokeWidth={2} />
        </button>
      </FriendRow>
      {failed && (
        <p role="alert" className="text-xs text-destructive text-right">
          {t("errorGeneric")}
        </p>
      )}
    </div>
  );
}

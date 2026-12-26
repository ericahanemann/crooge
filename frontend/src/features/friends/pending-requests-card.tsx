"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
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
  const router = useRouter();

  if (incoming.length === 0 && sent.length === 0) return null;

  const hasBoth = incoming.length > 0 && sent.length > 0;

  async function handleAccept(id: string) {
    const result = await acceptFriendRequestAction(id);
    if (result.ok) router.refresh();
  }

  async function handleDecline(id: string) {
    const result = await deleteFriendshipAction(id);
    if (result.ok) router.refresh();
  }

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
            <FriendRow key={f.id} user={f.user}>
              <button
                type="button"
                onClick={() => handleAccept(f.id)}
                aria-label={t("accept")}
                className="p-1.5 rounded-md text-highlight hover:bg-highlight/10 transition-colors cursor-pointer"
              >
                <Check size={18} strokeWidth={2} />
              </button>
              <button
                type="button"
                onClick={() => handleDecline(f.id)}
                aria-label={t("decline")}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </FriendRow>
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
            <FriendRow key={f.id} user={f.user}>
              <span className="text-xs text-muted-foreground font-sans uppercase tracking-wider">
                {t("pending")}
              </span>
              <button
                type="button"
                onClick={() => handleDecline(f.id)}
                aria-label={t("cancel")}
                className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
              >
                <X size={18} strokeWidth={2} />
              </button>
            </FriendRow>
          ))}
        </div>
      )}
    </div>
  );
}

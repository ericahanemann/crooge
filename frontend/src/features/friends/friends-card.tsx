"use client";

import { Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { loadConfirmDialog } from "@/components/load-confirm-dialog";
import { Input } from "@/components/ui/input";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { useRouter } from "@/i18n/navigation";
import type { Friendship } from "@/lib/types";
import { deleteFriendshipAction } from "./actions";
import { FriendRow } from "./friend-row";

const loadAddFriendDialog = () =>
  import("./add-friend-dialog").then((module) => module.AddFriendDialog);

/**
 * @prop unpaidCounts - unpaid shared expenses with each person, by user id.
 *   Removing a friend doesn't settle them, so the confirmation says so.
 */
interface FriendsCardProps {
  friends: Friendship[];
  unpaidCounts: Record<string, number>;
}

export function FriendsCard({ friends, unpaidCounts }: FriendsCardProps) {
  const t = useTranslations("friends");
  const router = useRouter();
  const [search, setSearch] = useState("");
  const add = useLazyDialog(loadAddFriendDialog, { whenIdle: true });
  const remove = useLazyDialog(loadConfirmDialog, { whenIdle: true });
  // Outlives the dialog being open, so it keeps its content while its close
  // animation plays.
  const [removingFriend, setRemovingFriend] = useState<Friendship | null>(null);

  const removingUnpaid = removingFriend
    ? (unpaidCounts[removingFriend.user.id] ?? 0)
    : 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter(
      (f) =>
        f.user.name.toLowerCase().includes(q) ||
        f.user.email.toLowerCase().includes(q),
    );
  }, [friends, search]);

  async function handleRemove(): Promise<
    { ok: true } | { ok: false; message: string }
  > {
    if (!removingFriend) return { ok: false, message: "" };
    const result = await deleteFriendshipAction(removingFriend.id);
    // The action's own message comes from the backend, always in English.
    if (!result.ok) return { ok: false, message: t("errorGeneric") };
    router.refresh();
    return { ok: true };
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-karantina text-2xl tracking-wide uppercase">
            {t("friendsCount", { count: friends.length })}
          </h2>
          <button
            type="button"
            onClick={add.show}
            onPointerEnter={add.preload}
            onFocus={add.preload}
            className="font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
          >
            {t("addFriend")}
          </button>
        </div>

        {friends.length > 0 && (
          <div className="relative mb-3">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t("searchPlaceholder")}
              placeholder={t("searchPlaceholder")}
              className="pl-9"
            />
          </div>
        )}

        {friends.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {t("emptyFriends")}
          </p>
        ) : filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {t("emptySearch")}
          </p>
        ) : (
          <div>
            {filtered.map((f) => (
              <FriendRow key={f.id} user={f.user}>
                <button
                  type="button"
                  onClick={() => {
                    setRemovingFriend(f);
                    remove.show();
                  }}
                  onPointerEnter={remove.preload}
                  onFocus={remove.preload}
                  aria-label={t("removeFriend", { name: f.user.name })}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} strokeWidth={1.5} />
                </button>
              </FriendRow>
            ))}
          </div>
        )}
      </div>

      {add.Dialog && <add.Dialog {...add.dialogProps} />}

      {removingFriend && remove.Dialog && (
        <remove.Dialog
          {...remove.dialogProps}
          title={t("removeTitle")}
          description={t("removeDescription", {
            name: removingFriend.user.name,
          })}
          confirmLabel={t("removeConfirm")}
          cancelLabel={t("removeCancel")}
          onConfirm={handleRemove}
        >
          {removingUnpaid > 0 && (
            <p className="font-sans text-sm text-foreground">
              {t("removeUnpaid", {
                name: removingFriend.user.name,
                count: removingUnpaid,
              })}
            </p>
          )}
          {removingFriend.sharedEnvelopes.length > 0 && (
            <p className="font-sans text-sm text-foreground">
              {t("removeSharedEnvelopes", {
                name: removingFriend.user.name,
                count: removingFriend.sharedEnvelopes.length,
                envelopes: removingFriend.sharedEnvelopes.join(", "),
              })}
            </p>
          )}
        </remove.Dialog>
      )}
    </>
  );
}

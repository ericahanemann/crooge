"use client";

import { Search, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import type { Friendship } from "@/lib/types";
import { deleteFriendshipAction } from "./actions";
import { AddFriendDialog } from "./add-friend-dialog";
import { FriendRow } from "./friend-row";

interface FriendsCardProps {
  friends: Friendship[];
}

export function FriendsCard({ friends }: FriendsCardProps) {
  const t = useTranslations("friends");
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [removingFriend, setRemovingFriend] = useState<Friendship | null>(null);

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
    if (result.ok) router.refresh();
    return result;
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
            onClick={() => setAddOpen(true)}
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
                  onClick={() => setRemovingFriend(f)}
                  aria-label={t("removeFriend")}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
                >
                  <Trash2 size={16} strokeWidth={1.5} />
                </button>
              </FriendRow>
            ))}
          </div>
        )}
      </div>

      <AddFriendDialog open={addOpen} onOpenChange={setAddOpen} />

      {removingFriend && (
        <ConfirmDialog
          open={!!removingFriend}
          onOpenChange={(open) => !open && setRemovingFriend(null)}
          title={t("removeTitle")}
          description={t("removeDescription", {
            name: removingFriend.user.name,
          })}
          confirmLabel={t("removeConfirm")}
          cancelLabel={t("removeCancel")}
          onConfirm={handleRemove}
        />
      )}
    </>
  );
}

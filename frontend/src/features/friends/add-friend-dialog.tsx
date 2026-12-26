"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { sendFriendRequestAction } from "./actions";

interface AddFriendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CODE_TO_KEY = {
  not_found: "errorNotFound",
  self: "errorSelf",
  already_friends: "errorAlreadyFriends",
  already_sent: "errorAlreadySent",
  pending_incoming: "errorPendingIncoming",
  unknown: "errorGeneric",
} as const;

export function AddFriendDialog({ open, onOpenChange }: AddFriendDialogProps) {
  const t = useTranslations("friends");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setError(null);
    const result = await sendFriendRequestAction(trimmed);
    setSubmitting(false);

    if (!result.ok) {
      setError(t(CODE_TO_KEY[result.code]));
      return;
    }

    onOpenChange(false);
    setEmail("");
    router.refresh();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) {
          setEmail("");
          setError(null);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t("addFriendTitle")}</DialogTitle>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div>
            <label
              htmlFor="add-friend-email"
              className="font-sans text-sm text-muted-foreground uppercase"
            >
              {t("addFriendEmail")}
            </label>
            <Input
              id="add-friend-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("addFriendEmailPlaceholder")}
              autoFocus
              className="mt-1"
            />
          </div>
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex justify-end gap-3">
            <DialogSecondaryButton onClick={() => onOpenChange(false)}>
              {t("removeCancel")}
            </DialogSecondaryButton>
            <DialogPrimaryButton
              type="submit"
              disabled={submitting || !email.trim()}
            >
              {submitting ? t("addFriendSubmitting") : t("addFriendSubmit")}
            </DialogPrimaryButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

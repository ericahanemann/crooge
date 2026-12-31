"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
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
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogTitle>{t("addFriendTitle")}</DialogTitle>
        <AddFriendForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted only while the dialog is open, which is what resets it. */
function AddFriendForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations("friends");
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<keyof typeof CODE_TO_KEY | null>(null);
  const message = error && t(CODE_TO_KEY[error]);
  // Every other error is about the email that was typed.
  const emailError = error === "unknown" ? null : message;
  const [submitting, startSubmitting] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) return;

    startSubmitting(async () => {
      setError(null);
      const result = await attempt(sendFriendRequestAction(trimmed), {
        ok: false,
        code: "unknown",
        message: "",
      });
      if (!result.ok) {
        setError(result.code);
        return;
      }
      // In one transition, so the dialog closes once the request is listed.
      startSubmitting(() => {
        router.refresh();
        onClose();
      });
    });
  }

  return (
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
          {...fieldErrorProps("add-friend-email", emailError)}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t("addFriendEmailPlaceholder")}
          autoFocus
          className="mt-1"
        />
      </div>
      <FieldError fieldId="add-friend-email" error={message} />
      <DialogFooter>
        <DialogSecondaryButton onClick={onClose}>
          {t("removeCancel")}
        </DialogSecondaryButton>
        <DialogPrimaryButton
          type="submit"
          disabled={submitting || !email.trim()}
        >
          {submitting ? t("addFriendSubmitting") : t("addFriendSubmit")}
        </DialogPrimaryButton>
      </DialogFooter>
    </form>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogDestructiveButton,
  DialogFooter,
  DialogPrimaryButton,
  DialogSecondaryButton,
  DialogTitle,
} from "@/components/ui/dialog";
import { attempt } from "@/lib/attempt";

/**
 * Generic confirmation dialog, for destructive actions unless told
 * otherwise — no trigger of its own,
 * controlled entirely by `open`/`onOpenChange` so a row's own Trash2 icon
 * button (rendered elsewhere) can open it programmatically. `onConfirm` may
 * fail (returns `{ ok: false, message }`), in which case the dialog stays
 * open and shows the error inline instead of closing.
 *
 * Confirming runs in a transition, so if `onConfirm` calls
 * `router.refresh()`, the dialog closes together with the refreshed page
 * showing up. Otherwise the row just deleted would still be there for a
 * moment, ready to be clicked again.
 */
interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  /** False for something that loses nothing: the button isn't red then. */
  destructive?: boolean;
  onConfirm: () => Promise<{ ok: true } | { ok: false; message: string }>;
  /** Extra fields between the description and the footer — e.g. a reauth password input (`DeleteAccountCard`). Most callers don't need this. */
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = true,
  onConfirm,
  children,
}: ConfirmDialogProps) {
  const ConfirmButton = destructive
    ? DialogDestructiveButton
    : DialogPrimaryButton;
  const t = useTranslations("dialogs.common");
  const [submitting, startSubmitting] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleConfirm() {
    startSubmitting(async () => {
      setError(null);
      const result = await attempt(onConfirm(), {
        ok: false,
        message: t("errorGeneric"),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      startSubmitting(() => onOpenChange(false));
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setError(null);
      }}
    >
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <p className="font-sans text-sm text-muted-foreground">{description}</p>
        {children}
        {error && <p className="text-xs text-destructive">{error}</p>}
        <DialogFooter>
          <DialogSecondaryButton onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </DialogSecondaryButton>
          <ConfirmButton onClick={handleConfirm} disabled={submitting}>
            {confirmLabel}
          </ConfirmButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

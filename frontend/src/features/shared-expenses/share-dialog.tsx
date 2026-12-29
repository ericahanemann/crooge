"use client";

import { useTranslations } from "next-intl";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRouter } from "@/i18n/navigation";
import type { SharedExpense } from "@/lib/types";
import {
  declineShareAction,
  dropShareAction,
  undoPaymentAction,
} from "./actions";
import { needsRefresh } from "./errors";
import { ResendShareDialog } from "./resend-share-dialog";
import { type SettleMode, SettleShareDialog } from "./settle-share-dialog";

export type DialogKind = SettleMode | "decline" | "resend" | "drop" | "undo";

/** Whatever dialog an action on a share opens. In a file of its own so that the card can load it, and the forms it brings, on demand. */
export function ShareDialog({
  kind,
  share,
  values,
  owedByMe,
  open,
  onOpenChange,
}: {
  kind: DialogKind;
  share: SharedExpense;
  /** What the texts mention. */
  values: { name: string; description: string; amount: string };
  owedByMe: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations("sharedExpenses");
  const router = useRouter();
  const dialog = { open, onOpenChange };

  if (kind === "pay" || kind === "receive" || kind === "expense") {
    return <SettleShareDialog mode={kind} share={share} {...dialog} />;
  }
  if (kind === "resend") return <ResendShareDialog share={share} {...dialog} />;

  const isInstallment = share.installmentTotal !== undefined;
  const { title, description, confirm, action } = {
    decline: {
      title: "declineTitle",
      description: isInstallment
        ? "declineInstallmentDescription"
        : "declineDescription",
      confirm: "decline",
      action: declineShareAction,
    },
    drop: {
      title: "dropTitle",
      description: isInstallment
        ? "dropInstallmentDescription"
        : "dropDescription",
      confirm: "drop",
      action: dropShareAction,
    },
    undo: {
      title: "undoTitle",
      description: owedByMe ? "undoFriendDescription" : "undoOwnerDescription",
      confirm: "undo",
      action: undoPaymentAction,
    },
  }[kind];

  return (
    <ConfirmDialog
      {...dialog}
      title={t(title)}
      description={t(description, values)}
      confirmLabel={t(confirm)}
      cancelLabel={t("cancel")}
      onConfirm={async () => {
        const result = await action(share.id);
        if (needsRefresh(result)) router.refresh();
        return result.ok
          ? { ok: true }
          : { ok: false, message: t(`errors.${result.code}`) };
      }}
    />
  );
}

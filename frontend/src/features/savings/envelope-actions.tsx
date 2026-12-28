"use client";

import { Archive, LogOut, Pencil, Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { Envelope, EnvelopeDetail } from "@/lib/types";
import {
  deleteEnvelopeAction,
  removeMemberAction,
  updateEnvelopeAction,
} from "./actions";
import { EnvelopeFormDialog } from "./envelope-form-dialog";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { InviteDialog } from "./invite-dialog";
import { MoneyDialog, type MoneyDialogMode } from "./money-dialog";

/** Edit, share, leave, archive and delete: what can be done with the envelope itself. */
export function EnvelopeMenu({ envelope }: { envelope: Envelope }) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const router = useRouter();
  const { shared } = envelope;
  const me = shared?.members.find((member) => member.isMe);
  const [dialog, setDialog] = useState<
    "edit" | "share" | "leave" | "archive" | "delete" | null
  >(null);
  const dialogProps = (kind: NonNullable<typeof dialog>) => ({
    open: dialog === kind,
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
  });

  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2">
      <IconButton label={t("editEnvelope")} onClick={() => setDialog("edit")}>
        <Pencil size={18} strokeWidth={1.5} />
      </IconButton>
      {!envelope.archived && (!shared || shared.isManager) && (
        <IconButton label={t("share.title")} onClick={() => setDialog("share")}>
          <UserPlus size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      {shared && (
        <IconButton label={t("share.leave")} onClick={() => setDialog("leave")}>
          <LogOut size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      {/* Only an empty one that isn't shared can be archived. */}
      {!envelope.archived && !shared && envelope.total === 0 && (
        <IconButton label={t("archive")} onClick={() => setDialog("archive")}>
          <Archive size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      <IconButton
        label={t("deleteEnvelope")}
        onClick={() => setDialog("delete")}
      >
        <Trash2 size={18} strokeWidth={1.5} />
      </IconButton>

      <EnvelopeFormDialog envelope={envelope} {...dialogProps("edit")} />
      <InviteDialog envelope={envelope} {...dialogProps("share")} />
      <ConfirmDialog
        {...dialogProps("leave")}
        title={t("share.leaveTitle")}
        description={t("share.leaveDescription", { name: envelope.name })}
        confirmLabel={t("share.leaveConfirm")}
        cancelLabel={tc("cancel")}
        onConfirm={async () => {
          if (!me) return { ok: true };
          const result = await removeMemberAction(envelope.id, me.user.id);
          if (!result.ok) {
            return { ok: false, message: t(`errors.${result.code}`) };
          }
          router.refresh();
          return { ok: true };
        }}
      />
      <ConfirmDialog
        {...dialogProps("archive")}
        title={t("archiveTitle")}
        description={t("archiveDescription", { name: envelope.name })}
        confirmLabel={t("archiveConfirm")}
        cancelLabel={tc("cancel")}
        onConfirm={async () => {
          const result = await updateEnvelopeAction(envelope.id, {
            archived: true,
          });
          if (!result.ok) {
            return { ok: false, message: t(`errors.${result.code}`) };
          }
          router.refresh();
          return { ok: true };
        }}
      />
      <ConfirmDialog
        {...dialogProps("delete")}
        title={t("deleteTitle")}
        description={t(
          shared ? "share.deleteDescription" : "deleteDescription",
          { name: envelope.name },
        )}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        onConfirm={async () => {
          const result = await deleteEnvelopeAction(envelope.id);
          if (!result.ok) {
            return { ok: false, message: t(`errors.${result.code}`) };
          }
          router.replace("/savings");
          return { ok: true };
        }}
      />
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-foreground outline-none transition-[filter] hover:brightness-125 focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
    >
      {children}
    </button>
  );
}

/** Add, take out and update the value. For an archived envelope, only reopening it. */
export function EnvelopeMoneyActions({
  envelope,
}: {
  envelope: EnvelopeDetail;
}) {
  const t = useTranslations("savings");
  const router = useRouter();
  // Outlives `open`, so the dialog keeps its content while its close
  // animation plays.
  const [mode, setMode] = useState<MoneyDialogMode>({ kind: "deposit" });
  const [open, setOpen] = useState(false);
  const [reopenError, setReopenError] = useState<EnvelopeErrorCode | null>(
    null,
  );
  const [reopening, startReopening] = useTransition();

  const show = (kind: "deposit" | "withdraw" | "value") => () => {
    setMode({ kind });
    setOpen(true);
  };

  const button =
    "w-full py-3 rounded-lg font-karantina text-2xl tracking-wide uppercase transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 disabled:pointer-events-none disabled:opacity-50 cursor-pointer";
  const secondary = `${button} bg-muted text-foreground border border-border hover:brightness-125`;

  if (envelope.archived) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          disabled={reopening}
          onClick={() =>
            startReopening(async () => {
              setReopenError(null);
              const result = await attempt(
                updateEnvelopeAction(envelope.id, { archived: false }),
                FAILED_REQUEST,
              );
              startReopening(() => {
                if (result.ok) router.refresh();
                else setReopenError(result.code);
              });
            })
          }
          className={secondary}
        >
          {t("reopen")}
        </button>
        {reopenError && (
          <p role="alert" className="text-xs text-destructive">
            {t(`errors.${reopenError}`)}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {/* The main action goes last, on the right, like in the dialogs. On a phone three don't fit in a row, so correcting the value, the rarest one, goes below. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={show("value")}
          className={`${button} max-sm:order-last max-sm:col-span-2 border border-border text-muted-foreground hover:bg-muted hover:text-foreground`}
        >
          {t("updateValue")}
        </button>
        <button
          type="button"
          onClick={show("withdraw")}
          disabled={envelope.total === 0}
          className={secondary}
        >
          {t("withdraw")}
        </button>
        <button
          type="button"
          onClick={show("deposit")}
          className={`${button} bg-primary text-primary-foreground hover:brightness-110`}
        >
          {t("deposit")}
        </button>
      </div>
      <MoneyDialog
        mode={mode}
        envelope={envelope}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

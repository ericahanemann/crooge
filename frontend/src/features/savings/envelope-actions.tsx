"use client";

import { Archive, LogOut, Pencil, Trash2, UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { loadConfirmDialog } from "@/components/load-confirm-dialog";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { Envelope, EnvelopeDetail } from "@/lib/types";
import {
  deleteEnvelopeAction,
  removeMemberAction,
  updateEnvelopeAction,
} from "./actions";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import {
  loadEnvelopeForm,
  loadInviteDialog,
  loadMoneyDialog,
} from "./lazy-dialogs";
import type { MoneyDialogMode } from "./money-dialog";

/** Edit, share, leave, archive and delete: what can be done with the envelope itself. */
export function EnvelopeMenu({ envelope }: { envelope: Envelope }) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const router = useRouter();
  const { id, name, shared, archived } = envelope;
  const form = useLazyDialog(loadEnvelopeForm);
  const invite = useLazyDialog(loadInviteDialog);
  const confirm = useLazyDialog(loadConfirmDialog, { whenIdle: true });
  // Outlives the dialog being open, so that it keeps its content while its
  // close animation plays.
  const [confirming, setConfirming] = useState<Confirmation>("delete");
  const ask = (what: Confirmation) => () => {
    setConfirming(what);
    confirm.show();
  };

  const confirmations = {
    leave: {
      title: t("share.leaveTitle"),
      description: t("share.leaveDescription", { name }),
      confirmLabel: t("share.leaveConfirm"),
      action: async () => {
        const me = shared?.members.find((member) => member.isMe);
        return me ? removeMemberAction(id, me.user.id) : { ok: true as const };
      },
      done: () => router.refresh(),
    },
    archive: {
      title: t("archiveTitle"),
      description: t("archiveDescription", { name }),
      confirmLabel: t("archiveConfirm"),
      action: () => updateEnvelopeAction(id, { archived: true }),
      done: () => router.refresh(),
    },
    delete: {
      title: t("deleteTitle"),
      description: t(shared ? "share.deleteDescription" : "deleteDescription", {
        name,
      }),
      confirmLabel: tc("delete"),
      action: () => deleteEnvelopeAction(id),
      done: () => router.replace("/savings"),
    },
  };
  const { action, done, ...texts } = confirmations[confirming];

  return (
    <div className="flex shrink-0 flex-wrap justify-end gap-2">
      <IconButton
        label={t("editEnvelope")}
        onClick={form.show}
        preload={form.preload}
      >
        <Pencil size={18} strokeWidth={1.5} />
      </IconButton>
      {!archived && (!shared || shared.isManager) && (
        <IconButton
          label={t("share.title")}
          onClick={invite.show}
          preload={invite.preload}
        >
          <UserPlus size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      {shared && (
        <IconButton
          label={t("share.leave")}
          onClick={ask("leave")}
          preload={confirm.preload}
        >
          <LogOut size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      {/* Only an empty one that isn't shared can be archived. */}
      {!archived && !shared && envelope.total === 0 && (
        <IconButton
          label={t("archive")}
          onClick={ask("archive")}
          preload={confirm.preload}
        >
          <Archive size={18} strokeWidth={1.5} />
        </IconButton>
      )}
      <IconButton
        label={t("deleteEnvelope")}
        onClick={ask("delete")}
        preload={confirm.preload}
      >
        <Trash2 size={18} strokeWidth={1.5} />
      </IconButton>

      {form.Dialog && <form.Dialog envelope={envelope} {...form.dialogProps} />}
      {invite.Dialog && (
        <invite.Dialog envelope={envelope} {...invite.dialogProps} />
      )}
      {confirm.Dialog && (
        <confirm.Dialog
          {...confirm.dialogProps}
          {...texts}
          cancelLabel={tc("cancel")}
          onConfirm={async () => {
            const result = await action();
            if (!result.ok) {
              return { ok: false, message: t(`errors.${result.code}`) };
            }
            done();
            return { ok: true };
          }}
        />
      )}
    </div>
  );
}

type Confirmation = "leave" | "archive" | "delete";

function IconButton({
  label,
  onClick,
  preload,
  children,
}: {
  label: string;
  onClick: () => void;
  /** Gets the code of what it opens, on the first sign of interest. */
  preload: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerEnter={preload}
      onFocus={preload}
      className="flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-foreground outline-none transition-[filter] hover:brightness-125 focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
    >
      {children}
    </button>
  );
}

/** Corrects the amount it sits next to, like the pencil on a transaction. Not for an archived envelope, which takes no changes. */
export function UpdateValueButton({ envelope }: { envelope: EnvelopeDetail }) {
  const t = useTranslations("savings");
  const { Dialog, dialogProps, show, preload } = useLazyDialog(loadMoneyDialog);
  if (envelope.archived) return null;
  return (
    <>
      <button
        type="button"
        aria-label={t("updateValue")}
        title={t("updateValue")}
        onClick={show}
        onPointerEnter={preload}
        onFocus={preload}
        className="flex size-8 shrink-0 items-center justify-center rounded text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
      >
        <Pencil size={18} strokeWidth={1.5} />
      </button>
      {Dialog && (
        <Dialog mode={{ kind: "value" }} envelope={envelope} {...dialogProps} />
      )}
    </>
  );
}

/** Add and take out money. For an archived envelope, only reopening it. */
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
  const money = useLazyDialog(loadMoneyDialog, { whenIdle: true });
  const [reopenError, setReopenError] = useState<EnvelopeErrorCode | null>(
    null,
  );
  const [reopening, startReopening] = useTransition();

  const show = (kind: "deposit" | "withdraw") => () => {
    setMode({ kind });
    money.show();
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
      {/* The main action goes last, on the right, like in the dialogs. */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={show("withdraw")}
          onPointerEnter={money.preload}
          onFocus={money.preload}
          disabled={envelope.total === 0}
          className={secondary}
        >
          {t("withdraw")}
        </button>
        <button
          type="button"
          onClick={show("deposit")}
          onPointerEnter={money.preload}
          onFocus={money.preload}
          className={`${button} bg-primary text-primary-foreground hover:brightness-110`}
        >
          {t("deposit")}
        </button>
      </div>
      {money.Dialog && (
        <money.Dialog mode={mode} envelope={envelope} {...money.dialogProps} />
      )}
    </>
  );
}

"use client";

import { Archive, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import type { Envelope } from "@/lib/types";
import { deleteEnvelopeAction, updateEnvelopeAction } from "./actions";
import { EnvelopeFormDialog } from "./envelope-form-dialog";
import { type EnvelopeErrorCode, FAILED_REQUEST } from "./errors";
import { MoneyDialog, type MoneyDialogMode } from "./money-dialog";

/** Edit, archive and delete: what can be done with the envelope itself. */
export function EnvelopeMenu({ envelope }: { envelope: Envelope }) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "archive" | "delete" | null>(
    null,
  );
  const dialogProps = (kind: NonNullable<typeof dialog>) => ({
    open: dialog === kind,
    onOpenChange: (open: boolean) => setDialog(open ? kind : null),
  });

  return (
    <div className="flex shrink-0 gap-2">
      <IconButton label={t("editEnvelope")} onClick={() => setDialog("edit")}>
        <Pencil size={18} strokeWidth={1.5} />
      </IconButton>
      {/* Only an empty one can be archived. */}
      {!envelope.archived && envelope.total === 0 && (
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
        description={t("deleteDescription", { name: envelope.name })}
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
export function EnvelopeMoneyActions({ envelope }: { envelope: Envelope }) {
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

  const solid =
    "w-full py-3 rounded-lg font-karantina text-2xl tracking-wide uppercase transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 disabled:pointer-events-none disabled:opacity-50 cursor-pointer";
  const secondary = `${solid} bg-muted text-foreground border border-border hover:brightness-125`;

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
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={show("deposit")}
          className={`${solid} bg-primary text-primary-foreground hover:brightness-110`}
        >
          {t("deposit")}
        </button>
        <button
          type="button"
          onClick={show("withdraw")}
          disabled={envelope.total === 0}
          className={secondary}
        >
          {t("withdraw")}
        </button>
      </div>
      <button
        type="button"
        onClick={show("value")}
        className="self-center font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors rounded outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
      >
        {t("updateValue")}
      </button>
      <MoneyDialog
        mode={mode}
        envelope={envelope}
        open={open}
        onOpenChange={setOpen}
      />
    </div>
  );
}

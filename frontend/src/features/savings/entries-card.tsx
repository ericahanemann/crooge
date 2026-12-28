"use client";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Flag,
  Landmark,
  type LucideIcon,
  Pencil,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { useRouter } from "@/i18n/navigation";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type {
  EnvelopeDetail,
  EnvelopeEntry,
  EnvelopeEntryKind,
} from "@/lib/types";
import { deleteEntryAction } from "./actions";
import { MoneyDialog } from "./money-dialog";
import { ENTRIES_STEP, MAX_ENTRIES } from "./pagination";

const ICONS: Record<EnvelopeEntryKind, LucideIcon> = {
  starting: Flag,
  deposit: ArrowDownLeft,
  withdrawal: ArrowUpRight,
  adjustment: SlidersHorizontal,
  yield: TrendingUp,
  tax: Landmark,
  joined: UserPlus,
  left: UserMinus,
};

/** An adjustment is the difference to a value typed in the past: updating the value again is the way to correct it. */
const EDITABLE: EnvelopeEntryKind[] = ["starting", "deposit", "withdrawal"];

/** The yield and the taxes aren't recorded, they follow from the rest. */
const DELETABLE: EnvelopeEntryKind[] = [...EDITABLE, "adjustment"];

/** An envelope's history. This is the only place where a deposit or withdrawal can be changed: in the month they're read-only. */
export function EntriesCard({ envelope }: { envelope: EnvelopeDetail }) {
  const t = useTranslations("savings");
  const tc = useTranslations("dialogs.common");
  const locale = useLocale();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();
  // Both outlive their `open`, so the dialogs keep their content while their
  // close animation plays.
  const [editing, setEditing] = useState<EnvelopeEntry | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<EnvelopeEntry | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const { items, total } = envelope.entries;

  // The year only when it isn't this one: the full date doesn't fit on one
  // line on a phone.
  const formatDate = (iso: string) => {
    const date = parseLocalDate(iso);
    return date.toLocaleDateString(toIntlLocale(locale), {
      day: "numeric",
      month: "short",
      year:
        date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
    });
  };

  const formatMonth = (iso: string) =>
    parseLocalDate(iso).toLocaleDateString(toIntlLocale(locale), {
      month: "long",
      year: "numeric",
    });

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-2 font-karantina text-2xl tracking-wide uppercase">
        {t("history")}
      </h2>

      {items.length === 0 ? (
        <p className="py-4 text-center font-sans text-sm text-muted-foreground">
          {t("noHistory")}
        </p>
      ) : (
        <ul className="space-y-1">
          {items.map((entry) => {
            const Icon = ICONS[entry.kind];
            const isMine = entry.person === undefined;
            return (
              <li
                key={entry.id}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 sm:py-2.5 hover:bg-muted/50 transition-colors"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight/10">
                  <Icon
                    size={16}
                    strokeWidth={1.5}
                    className="text-highlight"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-karantina text-xl sm:text-2xl tracking-wide uppercase">
                    {t(`kinds.${entry.kind}`)}
                  </p>
                  <p className="font-sans text-sm text-muted-foreground">
                    {!isMine && (
                      <>
                        <span className="text-foreground">
                          {entry.person?.name ?? t("share.someone")}
                        </span>
                        {" · "}
                      </>
                    )}
                    {entry.kind === "yield"
                      ? formatMonth(entry.date)
                      : formatDate(entry.date)}
                  </p>
                </div>
                {entry.amount !== 0 && (
                  <p className="shrink-0 font-sans text-sm font-semibold">
                    {entry.amount < 0 ? "-" : "+"}
                    {fmtCurrency(entry.amount, currency)}
                  </p>
                )}
                {isMine &&
                  !envelope.archived &&
                  DELETABLE.includes(entry.kind) && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      {EDITABLE.includes(entry.kind) && (
                        <button
                          type="button"
                          aria-label={t("editEntry")}
                          onClick={() => {
                            setEditing(entry);
                            setEditOpen(true);
                          }}
                          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <Pencil size={13} strokeWidth={1.5} />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={t("deleteEntry")}
                        onClick={() => {
                          setDeleting(entry);
                          setDeleteOpen(true);
                        }}
                        className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-destructive cursor-pointer"
                      >
                        <Trash2 size={13} strokeWidth={1.5} />
                      </button>
                    </div>
                  )}
              </li>
            );
          })}
        </ul>
      )}

      {items.length < Math.min(total, MAX_ENTRIES) && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={() =>
              router.replace(
                {
                  pathname: "/savings",
                  query: {
                    envelope: envelope.id,
                    entries: Math.min(items.length + ENTRIES_STEP, MAX_ENTRIES),
                  },
                },
                { scroll: false },
              )
            }
            className="px-4 py-1.5 rounded-lg border border-border font-karantina text-xl tracking-wide uppercase text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
          >
            {t("loadMore")}
          </button>
        </div>
      )}

      {editing && (
        <MoneyDialog
          mode={{ kind: "edit", entry: editing }}
          envelope={envelope}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("deleteEntryTitle")}
        description={t(
          deleting?.kind === "deposit" || deleting?.kind === "withdrawal"
            ? "deleteEntryDescription"
            : "deleteEntryOutsideDescription",
          { name: envelope.name },
        )}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        onConfirm={async () => {
          if (!deleting) return { ok: true };
          const result = await deleteEntryAction(envelope.id, deleting.id);
          if (!result.ok) {
            return { ok: false, message: t(`errors.${result.code}`) };
          }
          router.refresh();
          return { ok: true };
        }}
      />
    </section>
  );
}

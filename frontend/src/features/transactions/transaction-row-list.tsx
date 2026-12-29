"use client";

import { Pencil, Tag, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { CATEGORY_ICONS } from "@/features/categories/category-icons";
import type {
  CategoryId,
  ExpenseShare,
  TransactionPaymentMethod,
  TransactionTiming,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { deleteTransactionAction } from "./actions";
import { EditTransactionDialog } from "./edit-transaction-dialog";

// pre-formatted transaction data ready for client-side rendering

export type ResolvedTransactionItem = {
  id: string;
  date: string;
  category: CategoryId;
  categoryLabel: string;
  categoryIcon: string;
  description: string;
  /** Unsigned — sign is implied by `isIncome`, same convention as the create/edit dialogs. */
  amount: number;
  formattedAmount: string;
  isIncome: boolean;
  timing: TransactionTiming;
  paymentMethod?: TransactionPaymentMethod;
  /** Only present when paymentMethod is "credit". */
  creditCardId?: string;
  readOnly: boolean;
  /** What friends owe for this expense. */
  shares?: ExpenseShare[];
  /** "Shared with Ana, Bia". Present whenever `shares` is. */
  sharedLabel?: string;
  badge?: {
    label: string;
    highlight: boolean;
  };
};

export type ResolvedTransactionGroup = {
  date: string;
  formattedDate: string;
  items: ResolvedTransactionItem[];
};

export type ResolvedCategoryOption = {
  key: string;
  label: string;
};

/**
 * @prop groups - transactions to render, already grouped by date and
 *   already filtered by whatever search/category filter the caller owns
 *   (`TransactionsFilterClient` filters client-side; the monthly list filters
 *   server-side) — this component has no filtering concerns of its own.
 * @prop emptyStateLabel - shown when `groups` is empty. The caller already
 *   knows whether that's because there's nothing at all or because a filter
 *   matched nothing, and picks the right copy before rendering.
 * @prop fixedCreditCardId - passed through to `EditTransactionDialog` — set
 *   from the credit-card page's transaction list, where every row is
 *   implicitly on this one card and the payment-method toggle should stay
 *   hidden (mirrors `AddCardExpenseDialog`).
 */
interface TransactionRowListProps {
  groups: ResolvedTransactionGroup[];
  emptyStateLabel: string;
  fixedCreditCardId?: string;
}

/**
 * Renders grouped transaction rows plus the shared edit/delete dialog pair —
 * a single `EditTransactionDialog`/`ConfirmDialog` instance driven by
 * the row that was clicked rather than one dialog per row. Shared by
 * `TransactionsFilterClient` (credit-card page, client-side filtering) and
 * the monthly page's server-paginated list, so the row markup and dialog
 * wiring only exist once.
 */
export function TransactionRowList({
  groups,
  emptyStateLabel,
  fixedCreditCardId,
}: TransactionRowListProps) {
  const t = useTranslations("dialogs.editTransaction");
  const tc = useTranslations("dialogs.common");
  const router = useRouter();
  // The row outlives `open`, so the dialog keeps its content while its close
  // animation plays.
  const [editing, setEditing] = useState<ResolvedTransactionItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleting, setDeleting] = useState<ResolvedTransactionItem | null>(
    null,
  );
  const [deleteOpen, setDeleteOpen] = useState(false);

  return (
    <>
      {groups.length === 0 ? (
        <div className="py-8 text-center">
          <p className="font-karantina text-2xl tracking-wide uppercase text-muted-foreground">
            {emptyStateLabel}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <div key={group.date}>
              <p className="font-sans text-sm text-muted-foreground uppercase mb-2">
                {group.formattedDate}
              </p>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <TransactionRow
                    key={item.id}
                    item={item}
                    onEdit={() => {
                      setEditing(item);
                      setEditOpen(true);
                    }}
                    onDelete={() => {
                      setDeleting(item);
                      setDeleteOpen(true);
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <EditTransactionDialog
        transaction={editing}
        open={editOpen}
        onOpenChange={setEditOpen}
        fixedCreditCardId={fixedCreditCardId}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t("deleteTitle")}
        description={
          deleting?.timing !== "oneTime"
            ? t("deleteSeriesDescription")
            : t("deleteDescription")
        }
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        onConfirm={async () => {
          if (!deleting) return { ok: true };
          const result = await deleteTransactionAction(deleting.id);
          // The action's own message comes from the backend, always in English.
          if (!result.ok) return { ok: false, message: tc("errorGeneric") };
          router.refresh();
          return { ok: true };
        }}
      >
        {deleting && losesShares(deleting) && (
          <p className="font-sans text-sm text-foreground">
            {t("deleteSharedNote")}
          </p>
        )}
      </ConfirmDialog>
    </>
  );
}

/** Whether deleting this also deletes something friends still owe. For an installment, the later ones go too, and those may be unpaid even when this one isn't. */
function losesShares({ shares, timing }: ResolvedTransactionItem): boolean {
  if (!shares) return false;
  return (
    timing === "installment" || shares.some((share) => share.status !== "paid")
  );
}

function TransactionRow({
  item,
  onEdit,
  onDelete,
}: {
  item: ResolvedTransactionItem;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("dialogs.editTransaction");
  const id = `transaction-${item.id}`;
  const Icon = CATEGORY_ICONS[item.categoryIcon] ?? Tag;
  return (
    <div className="flex items-center gap-3 py-1.5 sm:py-2.5 px-2 rounded-lg hover:bg-muted/50 transition-colors">
      <div className="size-9 rounded-lg bg-highlight/10 flex items-center justify-center shrink-0">
        <Icon size={16} className="text-highlight" strokeWidth={1.5} />
      </div>
      <div className="flex-1 min-w-0">
        {/* Wraps, so that on a phone the badges go below the name rather than leaving no room for it. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <p className="max-w-full font-karantina text-xl sm:text-2xl tracking-wide text-foreground uppercase truncate">
            {item.categoryLabel}
          </p>
          {item.badge && (
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 font-sans text-xs shrink-0",
                item.badge.highlight
                  ? "bg-highlight/10 text-highlight"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {item.badge.label}
            </span>
          )}
          {item.sharedLabel && (
            <span
              role="img"
              aria-label={item.sharedLabel}
              title={item.sharedLabel}
              className="inline-flex h-5 shrink-0 items-center rounded-full bg-highlight/10 px-2 text-highlight"
            >
              <Users size={12} strokeWidth={2} />
            </span>
          )}
        </div>
        <p id={id} className="font-sans text-sm text-muted-foreground truncate">
          {item.description}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <p
          className={cn(
            "font-sans font-semibold text-sm",
            item.isIncome ? "text-highlight" : "text-foreground",
          )}
        >
          {item.formattedAmount}
        </p>
        {!item.readOnly && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={onEdit}
              id={`${id}-edit`}
              aria-label={t("edit")}
              // "Edit Groceries": which one, not just what.
              aria-labelledby={`${id}-edit ${id}`}
              className="flex items-center justify-center size-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <Pencil size={13} strokeWidth={1.5} />
            </button>
            <button
              type="button"
              onClick={onDelete}
              id={`${id}-delete`}
              aria-label={t("delete")}
              aria-labelledby={`${id}-delete ${id}`}
              className="flex items-center justify-center size-6 rounded text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer"
            >
              <Trash2 size={13} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

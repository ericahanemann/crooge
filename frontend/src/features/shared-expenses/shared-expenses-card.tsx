"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useAuth } from "@/features/auth/auth-provider";
import { usePathname, useRouter } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import type {
  SharedExpense,
  SharedExpenseBalance,
  SharedExpenseDirection,
  SharedExpensesPage,
} from "@/lib/types";
import {
  declineShareAction,
  dismissShareExpenseAction,
  dropShareAction,
  removeShareExpenseAction,
  type ShareActionResult,
  undoPaymentAction,
} from "./actions";
import { CollapsibleGroup } from "./collapsible-group";
import type { ShareErrorCode } from "./errors";
import { MAX_PAGE_SIZE, PAID_PAGE_STEP } from "./pagination";
import { ResendShareDialog } from "./resend-share-dialog";
import { type SettleMode, SettleShareDialog } from "./settle-share-dialog";
import {
  formatDate,
  ShareAction,
  SharedExpenseRow,
} from "./shared-expense-row";

type DialogKind = SettleMode | "decline" | "resend" | "drop" | "undo";

/**
 * @prop balances - totals per person; only those with something due in this
 *   direction are shown
 * @prop due - what can be settled now. For `owed_by_me` it also has the
 *   shares someone marked as received, whose expense the user can still add
 * @prop declined - only passed for `owed_to_me`: it's the owner who has to
 *   answer a declined share
 */
interface SharedExpensesCardProps {
  direction: SharedExpenseDirection;
  balances: SharedExpenseBalance[];
  due: SharedExpensesPage;
  upcoming: SharedExpensesPage;
  paid: SharedExpensesPage;
  declined?: SharedExpensesPage;
}

/** One side of the shared expenses on the Friends page: what the user owes, or what they're owed. */
export function SharedExpensesCard({
  direction,
  balances,
  due,
  upcoming,
  paid,
  declined,
}: SharedExpensesCardProps) {
  const t = useTranslations("sharedExpenses");
  const locale = useLocale();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const router = useRouter();
  const pathname = usePathname();
  const [dialog, setDialog] = useState<{
    kind: DialogKind;
    share: SharedExpense;
  } | null>(null);
  const [rowError, setRowError] = useState<{
    id: string;
    code: ShareErrorCode;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const owedByMe = direction === "owed_by_me";
  const people = balances
    .map((b) => ({
      user: b.user,
      amount: owedByMe ? b.owedByMe : b.owedToMe,
    }))
    .filter((person) => person.amount > 0);
  const total = people.reduce((sum, person) => sum + person.amount, 0);

  const open = (kind: DialogKind, share: SharedExpense) => () => {
    setRowError(null);
    setDialog({ kind, share });
  };

  /** For the actions that go through without a dialog. */
  const run =
    (
      action: (id: string) => Promise<ShareActionResult>,
      share: SharedExpense,
    ) =>
    () => {
      setRowError(null);
      startTransition(async () => {
        const result = await action(share.id);
        if (!result.ok) setRowError({ id: share.id, code: result.code });
        router.refresh();
      });
    };

  async function confirm(result: Promise<ShareActionResult>) {
    const settled = await result;
    router.refresh();
    return settled.ok
      ? { ok: true as const }
      : { ok: false as const, message: t(`errors.${settled.code}`) };
  }

  const errorFor = (share: SharedExpense) =>
    rowError?.id === share.id && (
      <p role="alert" className="basis-full text-xs text-destructive">
        {t(`errors.${rowError.code}`)}
      </p>
    );

  const isEmpty = due.items.length === 0 && !declined?.items.length;
  // The amount may have changed since the dialog was opened, and `share` is
  // what it shows and sends.
  const dialogShare =
    dialog &&
    (due.items.find((share) => share.id === dialog.share.id) ?? dialog.share);
  const dialogValues = dialogShare && {
    name: dialogShare.user.name,
    description: dialogShare.description,
    amount: fmtCurrency(dialogShare.amount, currency),
  };

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-karantina text-2xl tracking-wide uppercase">
          {t(owedByMe ? "youOwe" : "owedToYou")}
        </h2>
        <p className="font-sans text-xl font-semibold">
          {fmtCurrency(total, currency)}
        </p>
      </div>
      {/* With a single person this would only repeat the total. */}
      {people.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 font-sans text-sm text-muted-foreground">
          {people.map((person) => (
            <li key={person.user.id}>
              {person.user.name}{" "}
              <span className="font-semibold text-foreground">
                {fmtCurrency(person.amount, currency)}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isEmpty ? (
        <p className="text-sm text-muted-foreground py-4 text-center">
          {t(owedByMe ? "nothingToPay" : "nothingToReceive")}
        </p>
      ) : (
        <ul className="mt-1">
          {declined?.items.map((share) => (
            <SharedExpenseRow
              key={share.id}
              share={share}
              note={t("declinedBy", { name: share.user.name })}
            >
              <ShareAction primary onClick={open("resend", share)}>
                {t("resend")}
              </ShareAction>
              <ShareAction onClick={open("drop", share)}>
                {t("drop")}
              </ShareAction>
            </SharedExpenseRow>
          ))}
          {due.items.map((share) =>
            share.friendExpense ? (
              <SharedExpenseRow
                key={share.id}
                share={share}
                note={t("suggestExpense", { name: share.user.name })}
              >
                <ShareAction primary onClick={open("expense", share)}>
                  {t("addExpense")}
                </ShareAction>
                <ShareAction
                  disabled={pending}
                  onClick={run(dismissShareExpenseAction, share)}
                >
                  {t("dismiss")}
                </ShareAction>
                {errorFor(share)}
              </SharedExpenseRow>
            ) : (
              <SharedExpenseRow key={share.id} share={share}>
                <ShareAction
                  primary
                  onClick={open(owedByMe ? "pay" : "receive", share)}
                >
                  {t(owedByMe ? "markPaid" : "markReceived")}
                </ShareAction>
                {owedByMe && (
                  <ShareAction onClick={open("decline", share)}>
                    {t("decline")}
                  </ShareAction>
                )}
              </SharedExpenseRow>
            ),
          )}
        </ul>
      )}
      <MoreCount page={due} />

      {upcoming.total > 0 && (
        <CollapsibleGroup title={t("upcoming", { count: upcoming.total })}>
          <ul>
            {upcoming.items.map((share) => (
              <SharedExpenseRow key={share.id} share={share}>
                {owedByMe && (
                  <ShareAction onClick={open("decline", share)}>
                    {t("decline")}
                  </ShareAction>
                )}
              </SharedExpenseRow>
            ))}
          </ul>
          <MoreCount page={upcoming} />
        </CollapsibleGroup>
      )}

      {paid.total > 0 && (
        <CollapsibleGroup title={t("paid", { count: paid.total })}>
          <ul>
            {paid.items.map((share) => (
              <SharedExpenseRow
                key={share.id}
                share={share}
                note={
                  share.paidOn &&
                  t("paidOn", { date: formatDate(share.paidOn, locale) })
                }
              >
                {share.canUndo && (
                  <ShareAction onClick={open("undo", share)}>
                    {t("undo")}
                  </ShareAction>
                )}
                {share.friendExpense === "added" && (
                  <ShareAction
                    disabled={pending}
                    onClick={run(removeShareExpenseAction, share)}
                  >
                    {t("removeExpense")}
                  </ShareAction>
                )}
                {share.friendExpense && share.friendExpense !== "added" && (
                  <ShareAction onClick={open("expense", share)}>
                    {t("addExpense")}
                  </ShareAction>
                )}
                {errorFor(share)}
              </SharedExpenseRow>
            ))}
          </ul>
          {paid.items.length < paid.total && paid.pageSize < MAX_PAGE_SIZE && (
            <ShareAction
              onClick={() =>
                router.replace(
                  {
                    pathname,
                    query: { paid: paid.pageSize + PAID_PAGE_STEP },
                  },
                  { scroll: false },
                )
              }
            >
              {t("loadMore")}
            </ShareAction>
          )}
        </CollapsibleGroup>
      )}

      {dialog && dialogShare && dialogValues && (
        <>
          {(dialog.kind === "pay" ||
            dialog.kind === "receive" ||
            dialog.kind === "expense") && (
            <SettleShareDialog
              mode={dialog.kind}
              share={dialogShare}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog.kind === "resend" && (
            <ResendShareDialog
              share={dialogShare}
              onClose={() => setDialog(null)}
            />
          )}
          {dialog.kind === "decline" && (
            <ConfirmDialog
              open
              onOpenChange={(next) => !next && setDialog(null)}
              title={t("declineTitle")}
              description={t(
                dialogShare.installmentTotal
                  ? "declineInstallmentDescription"
                  : "declineDescription",
                dialogValues,
              )}
              confirmLabel={t("decline")}
              cancelLabel={t("cancel")}
              onConfirm={() => confirm(declineShareAction(dialogShare.id))}
            />
          )}
          {dialog.kind === "drop" && (
            <ConfirmDialog
              open
              onOpenChange={(next) => !next && setDialog(null)}
              title={t("dropTitle")}
              description={t(
                dialogShare.installmentTotal
                  ? "dropInstallmentDescription"
                  : "dropDescription",
                dialogValues,
              )}
              confirmLabel={t("drop")}
              cancelLabel={t("cancel")}
              onConfirm={() => confirm(dropShareAction(dialogShare.id))}
            />
          )}
          {dialog.kind === "undo" && (
            <ConfirmDialog
              open
              onOpenChange={(next) => !next && setDialog(null)}
              title={t("undoTitle")}
              description={t(
                owedByMe ? "undoFriendDescription" : "undoOwnerDescription",
                dialogValues,
              )}
              confirmLabel={t("undo")}
              cancelLabel={t("cancel")}
              onConfirm={() => confirm(undoPaymentAction(dialogShare.id))}
            />
          )}
        </>
      )}
    </section>
  );
}

/** Says so when there are more shares than one page holds, rather than leaving them out silently. */
function MoreCount({ page }: { page: SharedExpensesPage }) {
  const t = useTranslations("sharedExpenses");
  const more = page.total - page.items.length;
  if (more <= 0) return null;
  return (
    <p className="font-sans text-sm text-muted-foreground">
      {t("andMore", { count: more })}
    </p>
  );
}

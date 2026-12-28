"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Disclosure } from "@/components/disclosure";
import { useAuth } from "@/features/auth/auth-provider";
import { usePathname, useRouter } from "@/i18n/navigation";
import { attempt } from "@/lib/attempt";
import { fmtCurrency } from "@/lib/format";
import type {
  SharedExpense,
  SharedExpenseBalance,
  SharedExpenseList,
  SharedExpenseSide,
} from "@/lib/types";
import {
  declineShareAction,
  dismissShareExpenseAction,
  dropShareAction,
  removeShareExpenseAction,
  type ShareActionResult,
  undoPaymentAction,
} from "./actions";
import { FAILED_REQUEST, needsRefresh, type ShareErrorCode } from "./errors";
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
 * @prop declined - only passed for `owedToMe`: it's the owner who has to
 *   answer a declined share
 */
interface SharedExpensesCardProps extends SharedExpenseSide {
  direction: "owedByMe" | "owedToMe";
  balances: SharedExpenseBalance[];
  declined?: SharedExpenseList;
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
  // Outlives `dialogOpen`, so the dialog keeps its content while its close
  // animation plays.
  const [dialog, setDialog] = useState<{
    kind: DialogKind;
    share: SharedExpense;
  } | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [rowError, setRowError] = useState<{
    id: string;
    code: ShareErrorCode;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const owedByMe = direction === "owedByMe";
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
    setDialogOpen(true);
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
        const result = await attempt(action(share.id), FAILED_REQUEST);
        // In one transition, so the button stays disabled until the
        // refreshed list shows up.
        startTransition(() => {
          if (!result.ok) setRowError({ id: share.id, code: result.code });
          if (needsRefresh(result)) router.refresh();
        });
      });
    };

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
    <section className="flex flex-col rounded-xl border border-border bg-card p-5">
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
        // Takes the height left when the other card is the taller one.
        <p className="flex flex-1 items-center justify-center py-4 text-center text-sm text-muted-foreground">
          {t(owedByMe ? "nothingToPay" : "nothingToReceive")}
        </p>
      ) : (
        <ul className="mt-1">
          {declined?.items.map((share) => (
            <SharedExpenseRow key={share.id} share={share}>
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
      <MoreCount list={due} />

      {upcoming.total > 0 && (
        <FoldedList title={t("upcoming", { count: upcoming.total })}>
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
          <MoreCount list={upcoming} />
        </FoldedList>
      )}

      {paid.total > 0 && (
        <FoldedList title={t("paid", { count: paid.total })}>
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
          {paid.items.length < Math.min(paid.total, MAX_PAGE_SIZE) && (
            <ShareAction
              onClick={() =>
                router.replace(
                  {
                    pathname,
                    query: { paid: paid.items.length + PAID_PAGE_STEP },
                  },
                  { scroll: false },
                )
              }
            >
              {t("loadMore")}
            </ShareAction>
          )}
        </FoldedList>
      )}

      {dialog && dialogShare && dialogValues && (
        <ShareDialog
          // A new one each time, even if the last is still fading out.
          key={`${dialog.kind}-${dialog.share.id}`}
          kind={dialog.kind}
          share={dialogShare}
          values={dialogValues}
          owedByMe={owedByMe}
          open={dialogOpen}
          onOpenChange={setDialogOpen}
        />
      )}
    </section>
  );
}

/** Shares that need nothing from the user right now. */
function FoldedList({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Disclosure
      title={title}
      className="mt-2 border-t border-border pt-2"
      triggerClassName="rounded-md py-1 font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors"
    >
      {children}
    </Disclosure>
  );
}

function ShareDialog({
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

/** Says so when there are more shares than the list holds, rather than leaving them out silently. */
function MoreCount({ list }: { list: SharedExpenseList }) {
  const t = useTranslations("sharedExpenses");
  const more = list.total - list.items.length;
  if (more <= 0) return null;
  return (
    <p className="font-sans text-sm text-muted-foreground">
      {t("andMore", { count: more })}
    </p>
  );
}

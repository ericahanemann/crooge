"use client";

import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { Disclosure } from "@/components/disclosure";
import { MoneyInput } from "@/components/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { Link } from "@/i18n/navigation";
import { fmtCurrency } from "@/lib/format";
import { MAX_SHARES_PER_EXPENSE } from "@/lib/limits";
import { cn } from "@/lib/utils";
import type { ShareForm, SharePerson } from "./use-share-form";

const TEXT_BUTTON =
  "font-karantina text-2xl leading-none tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer";

interface ShareFieldsProps {
  form: ShareForm;
  currency: string;
  /** For an effect the user wouldn't expect. */
  note?: string;
}

/**
 * "Share with friends" section of the expense dialogs: who owes the user a
 * part of this expense, and how much. Folded, it says who it's shared with.
 */
export function ShareFields({ form, currency, note }: ShareFieldsProps) {
  const t = useTranslations("sharedExpenses.form");
  const names = form.people
    .filter((person) => person.selected)
    .map((person) => person.user.name);
  const isShared = names.length > 0;

  return (
    <Disclosure
      open={form.open}
      onOpenChange={form.setOpen}
      className="rounded-lg border border-border"
      triggerClassName="rounded-lg px-3 py-2"
      title={
        <span className="flex min-w-0 flex-1 items-center gap-2.5">
          <Users
            size={18}
            strokeWidth={1.5}
            className={cn(
              "shrink-0",
              isShared ? "text-highlight" : "text-muted-foreground",
            )}
          />
          <span className="min-w-0 flex-1">
            <span
              className={cn(
                "block font-karantina text-2xl tracking-wide uppercase",
                isShared ? "text-foreground" : "text-muted-foreground",
              )}
            >
              {t("share")}
            </span>
            {isShared && !form.open && (
              <span className="block truncate font-sans text-sm text-muted-foreground">
                {names.join(", ")} · {fmtCurrency(form.owed, currency)}
              </span>
            )}
          </span>
        </span>
      }
    >
      <div className="flex flex-col gap-2.5 px-3 pt-1 pb-3">
        {form.status === "loading" ? (
          <LoadingRows label={t("loading")} />
        ) : form.status === "failed" ? (
          <div className="flex items-center justify-between gap-3">
            <p className="font-sans text-sm text-muted-foreground">
              {t("loadFailed")}
            </p>
            <button
              type="button"
              onClick={form.loadFriends}
              className={TEXT_BUTTON}
            >
              {t("retry")}
            </button>
          </div>
        ) : form.people.length === 0 ? (
          <div className="flex items-center justify-between gap-3">
            <p className="font-sans text-sm text-muted-foreground">
              {t("noFriends")}
            </p>
            <Link href="/friends" className={cn(TEXT_BUTTON, "shrink-0")}>
              {t("addFriend")}
            </Link>
          </div>
        ) : (
          <>
            {note && (
              <p className="font-sans text-xs text-muted-foreground">{note}</p>
            )}
            <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {form.people.map((person) => (
                <PersonRow
                  key={person.user.id}
                  person={person}
                  currency={currency}
                  onToggle={() => form.toggle(person.user.id)}
                  onAmountChange={(value) =>
                    form.setAmount(person.user.id, value)
                  }
                />
              ))}
            </ul>
            {isShared && (
              <div className="flex min-h-8 items-center justify-between gap-3">
                <p className="font-sans text-sm text-muted-foreground">
                  {t("yourPart")}{" "}
                  <span
                    className={cn(
                      "font-semibold",
                      form.exceeds ? "text-destructive" : "text-foreground",
                    )}
                  >
                    {form.ownPart === null
                      ? "—"
                      : fmtCurrency(form.ownPart, currency)}
                  </span>
                </p>
                {!form.isEqual && (
                  <button
                    type="button"
                    onClick={form.splitEqually}
                    className={TEXT_BUTTON}
                  >
                    {t("splitEqually")}
                  </button>
                )}
              </div>
            )}
          </>
        )}
        {form.problem && (
          <p role="alert" className="text-xs text-destructive">
            {t(form.problem, { max: MAX_SHARES_PER_EXPENSE })}
          </p>
        )}
      </div>
    </Disclosure>
  );
}

function LoadingRows({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-1">
      {["first", "second"].map((row) => (
        <div key={row} className="flex min-h-11 items-center gap-2.5 pl-1">
          <div className="size-4 rounded bg-muted animate-pulse" />
          <div className="size-9 rounded-full bg-muted animate-pulse" />
          <div className="h-4 w-28 rounded bg-muted animate-pulse" />
        </div>
      ))}
    </div>
  );
}

function PersonRow({
  person,
  currency,
  onToggle,
  onAmountChange,
}: {
  person: SharePerson;
  currency: string;
  onToggle: () => void;
  onAmountChange: (value: string) => void;
}) {
  const t = useTranslations("sharedExpenses.form");
  const id = useId();
  const { user, share, selected, amount, blocked } = person;
  const hint = blocked
    ? t(`blocked.${blocked}`)
    : share?.status === "declined"
      ? t("declined")
      : null;

  return (
    <li className="flex min-h-11 items-center gap-2.5 pl-1">
      <Checkbox
        id={id}
        // Only the name: the label also holds the hint.
        aria-labelledby={`${id}-name`}
        checked={selected}
        disabled={blocked === "paid" || (blocked !== undefined && !share)}
        onCheckedChange={onToggle}
      />
      <label
        htmlFor={id}
        className="flex min-w-0 flex-1 items-center gap-2.5 cursor-pointer"
      >
        <FriendAvatar user={user} />
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} className="block truncate font-sans text-sm">
            {user.name}
          </span>
          {hint && (
            <span className="block font-sans text-xs text-muted-foreground">
              {hint}
            </span>
          )}
        </span>
      </label>
      {selected && (
        <div className="w-28 shrink-0">
          <MoneyInput
            aria-label={t("amountFor", { name: user.name })}
            value={amount}
            disabled={blocked !== undefined}
            onChange={(e) => onAmountChange(e.target.value)}
            currency={currency}
          />
        </div>
      )}
    </li>
  );
}

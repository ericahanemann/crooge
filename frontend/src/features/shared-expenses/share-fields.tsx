"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { MoneyInput } from "@/components/money-input";
import { Checkbox } from "@/components/ui/checkbox";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { fmtCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShareForm, SharePerson } from "./use-share-form";

interface ShareFieldsProps {
  form: ShareForm;
  currency: string;
  /** What the amounts apply to, when that isn't obvious (installments). */
  note?: string;
}

/**
 * "Share with friends" part of the expense dialogs: who owes the user a
 * part of this expense, and how much. Renders nothing for someone with no
 * friends to share with.
 */
export function ShareFields({ form, currency, note }: ShareFieldsProps) {
  const t = useTranslations("sharedExpenses.form");
  if (form.people.length === 0) return null;

  return (
    <div className="flex flex-col gap-2.5 rounded-lg border border-border p-3">
      {/* biome-ignore lint/a11y/noLabelWithoutControl: Checkbox renders a native input under the hood */}
      <label className="flex items-center gap-2 font-sans text-sm text-foreground cursor-pointer">
        <Checkbox
          checked={form.enabled}
          disabled={form.locked}
          onCheckedChange={form.setEnabled}
        />
        {t("share")}
      </label>

      {form.enabled && (
        <>
          {note && (
            <p className="font-sans text-xs text-muted-foreground">{note}</p>
          )}
          <ul className="flex max-h-52 flex-col gap-1 overflow-y-auto">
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
                className="font-karantina text-2xl leading-none tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                {t("splitEqually")}
              </button>
            )}
          </div>
          {form.error && (
            <p role="alert" className="text-xs text-destructive">
              {form.error}
            </p>
          )}
        </>
      )}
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
  const hint =
    blocked === "paid"
      ? t("paid")
      : blocked === "currency"
        ? t("otherCurrency")
        : blocked === "not_friends"
          ? t("notFriends")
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

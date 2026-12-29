"use client";

import { useLocale, useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import { useAuth } from "@/features/auth/auth-provider";
import { FriendAvatar } from "@/features/friends/friend-avatar";
import { fmtCurrency, parseLocalDate, toIntlLocale } from "@/lib/format";
import type { SharedExpense } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SharedExpenseRowProps {
  share: SharedExpense;
  /** One more line under the details, e.g. when it was paid. */
  note?: string;
  /** `ShareAction` buttons. */
  children?: ReactNode;
}

/**
 * One share, from either side. The actions sit on their own line, as text
 * rather than icons: paying and declining move money or answer a person, so
 * they shouldn't depend on guessing what an icon means, and a phone has no
 * room for them next to the amount.
 */
export function SharedExpenseRow({
  share,
  note,
  children,
}: SharedExpenseRowProps) {
  const t = useTranslations("sharedExpenses");
  const locale = useLocale();
  const { user } = useAuth();
  const currency = user?.currency ?? "BRL";
  const titleId = useId();

  return (
    <li className="flex gap-3 py-2.5">
      <FriendAvatar user={share.user} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            {/* Wraps, so that on a phone the badges go below the name rather than leaving no room for it. */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
              <p
                id={titleId}
                className="max-w-full font-karantina text-2xl leading-tight tracking-wide uppercase truncate"
              >
                {share.description}
              </p>
              {share.installmentTotal && (
                <span className="inline-flex items-center rounded-full px-2 py-0.5 font-sans text-xs shrink-0 bg-highlight/10 text-highlight">
                  {t("installment", {
                    current: share.installmentCurrent ?? 0,
                    total: share.installmentTotal,
                  })}
                </span>
              )}
              {share.status === "declined" && (
                <span className="inline-flex items-center rounded-full border border-destructive px-2 py-px font-sans text-xs shrink-0 text-destructive">
                  {t("declined")}
                </span>
              )}
            </div>
            <p className="mt-0.5 font-sans text-sm text-muted-foreground">
              {share.user.name} · {formatDate(share.date, locale)}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="font-sans font-semibold text-sm leading-7">
              {fmtCurrency(share.amount, currency)}
            </p>
            {share.amount !== share.totalAmount && (
              <p className="font-sans text-xs text-muted-foreground">
                {t("ofTotal", {
                  total: fmtCurrency(share.totalAmount, currency),
                })}
              </p>
            )}
          </div>
        </div>
        {note && <p className="font-sans text-sm text-foreground">{note}</p>}
        {children && (
          // Names the expense, so "Mark as paid" says which one.
          <fieldset
            aria-labelledby={titleId}
            className="flex flex-wrap items-center gap-x-5"
          >
            {children}
          </fieldset>
        )}
      </div>
    </li>
  );
}

/** "May 13", with the year when it isn't this one. */
export function formatDate(date: string, locale: string): string {
  const parsed = parseLocalDate(date);
  return parsed.toLocaleDateString(toIntlLocale(locale), {
    day: "numeric",
    month: "short",
    year:
      parsed.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export function ShareAction({
  primary = false,
  ...props
}: Omit<React.ComponentProps<"button">, "className"> & { primary?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "py-1 font-karantina text-2xl tracking-wide uppercase transition-colors cursor-pointer disabled:pointer-events-none disabled:opacity-50",
        primary
          ? "text-highlight hover:text-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
      {...props}
    />
  );
}

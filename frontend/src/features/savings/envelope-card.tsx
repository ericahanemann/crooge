import { LifeBuoy, Mail, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LinkPending } from "@/components/link-pending";
import { Link } from "@/i18n/navigation";
import { fmtCurrency, fmtPercent } from "@/lib/format";
import type { Envelope } from "@/lib/types";
import { GoalBar } from "./goal-bar";

/** One envelope on the savings page. The whole card leads to its details. */
export function EnvelopeCard({
  envelope,
  currency,
}: {
  envelope: Envelope;
  currency: string;
}) {
  const t = useTranslations("savings");
  const locale = useLocale();
  const { id, name, goal, shared, emergency } = envelope;
  const { total, available } = shared ?? envelope;
  const names =
    shared &&
    [...shared.members.filter((member) => !member.isMe), ...shared.invites]
      .map(({ user }) => user.name)
      .join(", ");
  return (
    <Link
      href={{ pathname: "/savings", query: { envelope: id } }}
      className="relative flex flex-col gap-3.5 rounded-xl border border-border bg-card p-5 outline-none transition-colors hover:border-highlight/50 focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight/10">
          {emergency ? (
            <LifeBuoy
              size={16}
              strokeWidth={1.5}
              role="img"
              aria-label={t("emergency.label")}
              className="text-highlight"
            />
          ) : (
            <Mail size={16} strokeWidth={1.5} className="text-highlight" />
          )}
        </span>
        <h2 className="truncate font-karantina text-2xl tracking-wide uppercase">
          {name}
        </h2>
        {shared && (
          <span
            role="img"
            aria-label={t("share.sharedWith", { names: names ?? "" })}
            title={t("share.sharedWith", { names: names ?? "" })}
            className="ml-auto inline-flex h-5 shrink-0 items-center rounded-full bg-highlight/10 px-2 text-highlight"
          >
            <Users size={12} strokeWidth={2} />
          </span>
        )}
      </div>
      <div className="font-sans">
        <p className="text-3xl font-bold">{fmtCurrency(total, currency)}</p>
        {shared ? (
          <p className="text-sm text-muted-foreground">
            {t("share.cardPart", {
              amount: fmtCurrency(envelope.total, currency),
            })}
          </p>
        ) : (
          envelope.yield && (
            <p className="text-sm text-muted-foreground">
              {t("cdiPercent", {
                percent: fmtPercent(envelope.yield.cdiPercent, locale),
              })}
            </p>
          )
        )}
      </div>
      {goal && (
        <div className="mt-auto">
          <GoalBar available={available} goal={goal} currency={currency} />
        </div>
      )}
      <LinkPending />
    </Link>
  );
}

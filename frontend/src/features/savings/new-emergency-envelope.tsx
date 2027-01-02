"use client";

import { LifeBuoy } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { loadEnvelopeForm } from "./lazy-dialogs";

/**
 * Where the emergency envelope would be, while there isn't one. Dashed and
 * without the cards' background, so it isn't taken for an envelope.
 */
export function NewEmergencyEnvelope({
  suggestedGoal,
}: {
  suggestedGoal?: number;
}) {
  const t = useTranslations("savings");
  const { Dialog, dialogProps, show, preload, loading } =
    useLazyDialog(loadEnvelopeForm);
  return (
    <>
      <button
        type="button"
        onClick={show}
        onPointerEnter={preload}
        onFocus={preload}
        aria-busy={loading}
        className="flex items-center justify-center gap-3 rounded-xl border border-dashed border-muted-foreground/40 p-5 text-muted-foreground outline-none transition-colors hover:border-highlight/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-highlight/10">
          <LifeBuoy size={16} strokeWidth={1.5} className="text-highlight" />
        </span>
        <span className="font-karantina text-2xl tracking-wide uppercase">
          {t("emergency.new")}
        </span>
      </button>
      {Dialog && <Dialog emergency={{ suggestedGoal }} {...dialogProps} />}
    </>
  );
}

"use client";

import { useTranslations } from "next-intl";
import { useLazyDialog } from "@/components/use-lazy-dialog";
import { loadEnvelopeForm } from "./lazy-dialogs";

export function NewEnvelopeButton() {
  const t = useTranslations("savings");
  const { Dialog, dialogProps, show, preload, loading } = useLazyDialog(
    loadEnvelopeForm,
    { whenIdle: true },
  );
  return (
    <>
      <button
        type="button"
        onClick={show}
        onPointerEnter={preload}
        onFocus={preload}
        aria-busy={loading}
        className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
      >
        {t("newEnvelope")}
      </button>
      {Dialog && <Dialog {...dialogProps} />}
    </>
  );
}

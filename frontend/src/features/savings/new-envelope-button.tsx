"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { EnvelopeFormDialog } from "./envelope-form-dialog";

export function NewEnvelopeButton() {
  const t = useTranslations("savings");
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer"
      >
        {t("newEnvelope")}
      </button>
      <EnvelopeFormDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

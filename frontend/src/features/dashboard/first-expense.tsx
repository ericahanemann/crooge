"use client";

import { useTranslations } from "next-intl";
import { useLazyDialog } from "@/components/use-lazy-dialog";

const loadExpenseDialog = () =>
  import("@/features/transactions/add-expense-dialog").then(
    (module) => module.ExpenseDialog,
  );

/** Instead of the headline while there's nothing to add up, with the way to change that. */
export function FirstExpense() {
  const t = useTranslations();
  const { Dialog, dialogProps, show, preload, loading } = useLazyDialog(
    loadExpenseDialog,
    { whenIdle: true },
  );
  return (
    <div className="flex flex-col items-center gap-3.5 py-12 text-center sm:py-24">
      <div>
        <h2 className="font-karantina text-2xl tracking-wide text-muted-foreground uppercase">
          {t("dashboard.empty")}
        </h2>
        <p className="mt-1 font-sans text-sm text-muted-foreground">
          {t("dashboard.emptyHint")}
        </p>
      </div>
      <button
        type="button"
        onClick={show}
        onPointerEnter={preload}
        onFocus={preload}
        aria-busy={loading}
        className="rounded-lg bg-primary px-6 py-3 font-karantina text-2xl tracking-wide text-primary-foreground uppercase transition-[filter] hover:brightness-110 cursor-pointer"
      >
        {t("monthly.addExpense")}
      </button>
      {Dialog && <Dialog {...dialogProps} />}
    </div>
  );
}

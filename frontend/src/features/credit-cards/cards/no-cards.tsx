import { useTranslations } from "next-intl";
import { AddCreditCardDialog } from "./add-credit-card-dialog";

/** What both credit card pages show to someone without a card: the way to add the first one. */
export function NoCards() {
  const t = useTranslations("creditCards");

  return (
    <div className="flex-1 overflow-auto p-4 sm:p-7 flex flex-col items-center justify-center gap-5">
      <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
        {t("noCards")}
      </span>
      <AddCreditCardDialog />
    </div>
  );
}

import { useTranslations } from "next-intl";
import { SavingsSkeleton } from "@/features/savings/savings-skeleton";
import { PageHeader } from "@/features/shell/page-header";

/** What a click in the menu shows right away: the page as it will be, waiting only for the amounts. */
export default function SavingsLoading() {
  const t = useTranslations("savings");
  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <PageHeader title={t("title")} />
      <div className="flex-1 overflow-auto p-4 sm:p-7">
        <SavingsSkeleton />
      </div>
    </div>
  );
}

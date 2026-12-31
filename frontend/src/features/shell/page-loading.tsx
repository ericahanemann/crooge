import { useTranslations } from "next-intl";

/**
 * the route-level loading screen of the signed-in pages without one of their
 * own: what a click in the menu shows at once while the next page renders on
 * the server. Each route opts in with a `loading.tsx` that exports it, rather
 * than one `loading.tsx` for the whole `(app)` group, because that boundary
 * also wraps the first load: Monthly can't have one (see its page)
 */
export function PageLoading() {
  const t = useTranslations("loading");
  return (
    <div className="flex flex-col flex-1 items-center justify-center">
      <span className="font-karantina text-2xl tracking-wide text-muted-foreground">
        {t("title")}
      </span>
    </div>
  );
}

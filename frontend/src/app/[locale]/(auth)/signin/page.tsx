import { useTranslations } from "next-intl";
import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { AuthSigninForm } from "@/components/auth/auth-signin-form";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("signin", {
  canonicalPath: "/signin",
});

/**
 * server component (no "use client") — the `Math.random()` subtitle pick below runs
 * per-request on the server, before render, so there's no hydration mismatch
 */
export default function SigninPage() {
  const t = useTranslations("auth.signin");
  const subtitles = t.raw("subtitles") as string[];
  const subtitle = subtitles[Math.floor(Math.random() * subtitles.length)];

  return (
    <AuthPageShell
      heading={t("heading")}
      title={t("title")}
      subtitle={subtitle}
    >
      <AuthSigninForm />
    </AuthPageShell>
  );
}

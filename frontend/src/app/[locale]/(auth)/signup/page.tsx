import { useTranslations } from "next-intl";
import { AuthPageShell } from "@/components/auth/auth-page-shell";
import { AuthSignupForm } from "@/components/auth/auth-signup-form";
import { pageMetadata } from "@/lib/metadata";

export const generateMetadata = pageMetadata("signup", {
  canonicalPath: "/signup",
});

/** same pattern as `SigninPage`: server-rendered, random subtitle picked per-request from `auth.signup.subtitles` */
export default function SignupPage() {
  const t = useTranslations("auth.signup");
  const subtitles = t.raw("subtitles") as string[];
  const subtitle = subtitles[Math.floor(Math.random() * subtitles.length)];

  return (
    <AuthPageShell
      heading={t("heading")}
      title={t("title")}
      subtitle={subtitle}
    >
      <AuthSignupForm />
    </AuthPageShell>
  );
}

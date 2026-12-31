"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resolveStarterCategories } from "@/features/categories/categories";
import { Link, useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api-error";
import { useAuth } from "./auth-provider";
import { GoogleSignInButton } from "./google-sign-in-button";
import {
  isPasswordValid,
  PasswordRequirementsList,
} from "./password-requirements";

/** sign-up form (name + email + password + "Sign up with Google" button); wired to `useAuth().register`/`loginWithGoogle` */
export function AuthSignupForm() {
  const t = useTranslations("auth.signup");
  // untranslated root translator — `resolveStarterCategories` needs the
  // full dotted `categories.expense.*`/`categories.income.*` keys, not a
  // namespace-scoped one, since it's shared with server components that
  // resolve the same keys from different namespaces.
  const tRoot = useTranslations();
  const currentLocale = useLocale();
  const router = useRouter();
  const { register, loginWithGoogle } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [error, setError] = useState<{
    message: string;
    /** The id of the field it's about, if it's about one. */
    field?: string;
  } | null>(null);
  const [submitting, startSubmitting] = useTransition();

  const errorProps = (field: string) =>
    fieldErrorProps(field, error?.field === field ? error.message : null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isPasswordValid(password)) {
      setError({ message: t("errorWeakPassword"), field: "password" });
      return;
    }

    startSubmitting(async () => {
      try {
        await register(name, email, password, resolveStarterCategories(tRoot));
        router.push("/");
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          setError({ message: t("errorEmailTaken"), field: "email" });
        } else if (err instanceof ApiError && err.issues?.password) {
          setError({ message: t("errorWeakPassword"), field: "password" });
        } else {
          setError({ message: t("errorGeneric") });
        }
      }
    });
  }

  function handleGoogleToken(idToken: string) {
    startSubmitting(async () => {
      setError(null);
      try {
        const user = await loginWithGoogle(
          idToken,
          resolveStarterCategories(tRoot),
        );
        // Usually a no-op redirect (a brand-new account's locale is carried
        // up to match this page's), but "sign up with Google" can also
        // resolve to an existing account (someone who already has one
        // clicking the wrong button) — same "server wins" case the signin
        // page handles, so this needs the same check.
        if (user.locale !== currentLocale) {
          router.push("/", { locale: user.locale });
        } else {
          router.push("/");
        }
      } catch (err) {
        setError({
          message:
            err instanceof ApiError && err.status === 409
              ? t("errorGoogleAccountExists")
              : t("errorGeneric"),
        });
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <p className="font-sans text-sm text-muted-foreground text-center">
        {t("intro")}
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="name"
            className="font-sans text-sm text-muted-foreground uppercase font-normal"
          >
            {t("nameLabel")}
          </Label>
          <Input
            id="name"
            type="text"
            placeholder={t("namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            required
            disabled={submitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="email"
            className="font-sans text-sm text-muted-foreground uppercase font-normal"
          >
            {t("emailLabel")}
          </Label>
          <Input
            id="email"
            {...errorProps("email")}
            type="email"
            placeholder={t("emailPlaceholder")}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            disabled={submitting}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="password"
            className="font-sans text-sm text-muted-foreground uppercase font-normal"
          >
            {t("passwordLabel")}
          </Label>
          <Input
            id="password"
            {...errorProps("password")}
            type="password"
            placeholder={t("passwordPlaceholder")}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            onFocus={() => setPasswordFocused(true)}
            onBlur={() => setPasswordFocused(false)}
            autoComplete="new-password"
            required
            minLength={8}
            disabled={submitting}
          />
          <PasswordRequirementsList
            password={password}
            visible={passwordFocused || password.length > 0}
          />
        </div>

        <FieldError fieldId={error?.field ?? "signup"} error={error?.message} />

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 mt-1 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:brightness-100"
        >
          {submitting ? t("submitting") : t("submit")}
        </button>
      </form>

      <div className="relative flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="font-sans text-xs text-muted-foreground">
          {t("or")}
        </span>
        <div className="flex-1 h-px bg-border" />
      </div>

      <GoogleSignInButton
        text="signup_with"
        onToken={handleGoogleToken}
        disabled={submitting}
      />

      <p className="font-sans text-sm text-center text-muted-foreground">
        {t("hasAccount")}{" "}
        <Link
          href="/signin"
          className="text-foreground underline underline-offset-4 hover:text-highlight transition-colors"
        >
          {t("signIn")}
        </Link>
      </p>
    </div>
  );
}

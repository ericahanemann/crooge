"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { FieldError, fieldErrorProps } from "@/components/field-error";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/features/auth/auth-provider";
import { GoogleSignInButton } from "@/features/auth/google-sign-in-button";
import {
  isPasswordValid,
  PasswordRequirementsList,
} from "@/features/auth/password-requirements";
import { useRouter } from "@/i18n/navigation";
import { ApiError } from "@/lib/api-error";

/**
 * Name, email, and password change, all in one form/one Save — merged
 * (rather than a separate security card + dialog) since every field here
 * shares the same `currentPassword` reauth requirement and the same
 * submit/error cycle. `currentPassword` reveals once either an identity
 * field (email) or the new-password fields need it *and the account has
 * one to confirm* — a Google-only account (`!user.hasPassword`) has
 * nothing to reauth against, so the field never appears and the section
 * heading/hint read "SET PASSWORD" instead of "CHANGE PASSWORD" (see
 * `backend/src/modules/auth/routes/update-me.ts`/`update-password.ts`,
 * which apply the exact same condition server-side). `confirmPassword`
 * reveals once a new password is being typed.
 *
 * On submit: `name`/`email` go through `updateProfile` (`PATCH /me`) first,
 * then — only if a new password was entered — `changePassword`
 * (`PATCH /me/password`) runs last, since it ends this device's session;
 * doing it last means a simultaneous name/email change isn't lost if the
 * user backs out of changing their password after fixing a validation
 * error.
 */
export function ProfileCard() {
  const t = useTranslations("profile.profileCard");
  const { user, updateProfile, changePassword, linkGoogleAccount } = useAuth();
  const router = useRouter();

  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPasswordFocused, setNewPasswordFocused] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<{
    message: string;
    /** The id of the field it's about, if it's about one. */
    field?: string;
  } | null>(null);
  const [saving, startSaving] = useTransition();
  const [saved, setSaved] = useState(false);
  const [googleLinkError, setGoogleLinkError] = useState<string | null>(null);
  const [googleLinked, setGoogleLinked] = useState(false);

  if (!user) return null;
  // Captured as a primitive — same reason `PreferencesCard` does this:
  // TS's control-flow narrowing of the null check above doesn't reach
  // into the nested function *declarations* below (`handleSubmit`), only
  // into arrow expressions defined after the check.
  const hasPassword = user.hasPassword;

  const emailChanged = email !== user.email;
  const nameChanged = name !== user.name;
  const changingPassword = newPassword.length > 0;
  // Nothing to reauth against on a password-less (Google-only) account —
  // same condition the backend applies (`PATCH /me`/`PATCH /me/password`
  // both skip the `currentPassword` requirement when `!hasPassword`).
  const needsCurrentPassword =
    (emailChanged || changingPassword) && hasPassword;
  const dirty = emailChanged || nameChanged || changingPassword;

  function resetPasswordFields() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  }

  async function handleGoogleLinkToken(idToken: string) {
    setGoogleLinkError(null);
    try {
      await linkGoogleAccount(idToken);
      setGoogleLinked(true);
      setTimeout(() => setGoogleLinked(false), 1500);
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setGoogleLinkError(t("errorGoogleEmailMismatch"));
      } else if (err instanceof ApiError && err.status === 409) {
        setGoogleLinkError(t("errorGoogleAlreadyLinked"));
      } else {
        setGoogleLinkError(t("errorGeneric"));
      }
    }
  }

  const errorProps = (field: string) =>
    fieldErrorProps(field, error?.field === field ? error.message : null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (changingPassword) {
      if (!isPasswordValid(newPassword)) {
        setError({
          message: t("errorWeakPassword"),
          field: "profile-new-password",
        });
        return;
      }
      if (newPassword !== confirmPassword) {
        setError({
          message: t("errorPasswordMismatch"),
          field: "profile-confirm-password",
        });
        return;
      }
    }

    startSaving(async () => {
      try {
        if (nameChanged || emailChanged) {
          await updateProfile({
            ...(nameChanged ? { name } : {}),
            ...(emailChanged
              ? { email, ...(hasPassword ? { currentPassword } : {}) }
              : {}),
          });
        }

        if (changingPassword) {
          await changePassword(
            hasPassword ? currentPassword : undefined,
            newPassword,
          );
          router.push("/signin");
          return;
        }

        resetPasswordFields();
        setSaved(true);
        setTimeout(() => setSaved(false), 1500);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setError({
            message: t("errorIncorrectPassword"),
            field: "profile-current-password",
          });
        } else if (err instanceof ApiError && err.status === 409) {
          setError({ message: t("errorEmailTaken"), field: "profile-email" });
        } else {
          setError({ message: t("errorGeneric") });
        }
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-card border border-border rounded-xl p-5 flex flex-col gap-3.5"
    >
      <p className="font-karantina text-2xl tracking-wide text-foreground uppercase">
        {t("heading")}
      </p>

      <div className="flex flex-col gap-1.5">
        <Label
          htmlFor="profile-name"
          className="font-sans text-sm text-muted-foreground uppercase font-normal"
        >
          {t("nameLabel")}
        </Label>
        <Input
          id="profile-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete="name"
          required
          disabled={saving}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label
          htmlFor="profile-email"
          className="font-sans text-sm text-muted-foreground uppercase font-normal"
        >
          {t("emailLabel")}
        </Label>
        <Input
          id="profile-email"
          {...errorProps("profile-email")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          disabled={saving}
        />
      </div>

      <p className="font-karantina text-2xl tracking-wide text-foreground uppercase">
        {user.hasPassword ? t("passwordHeading") : t("setPasswordHeading")}
      </p>

      <div className="flex flex-col gap-1.5">
        <Label
          htmlFor="profile-new-password"
          className="font-sans text-sm text-muted-foreground uppercase font-normal"
        >
          {t("newPasswordLabel")}
        </Label>
        <Input
          id="profile-new-password"
          {...errorProps("profile-new-password")}
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          onFocus={() => setNewPasswordFocused(true)}
          onBlur={() => setNewPasswordFocused(false)}
          autoComplete="new-password"
          minLength={8}
          disabled={saving}
        />
        <PasswordRequirementsList
          password={newPassword}
          visible={newPasswordFocused || newPassword.length > 0}
        />
        <p className="font-sans text-xs text-muted-foreground">
          {user.hasPassword ? t("newPasswordHint") : t("setPasswordHint")}
        </p>
      </div>

      {changingPassword && (
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="profile-confirm-password"
            className="font-sans text-sm text-muted-foreground uppercase font-normal"
          >
            {t("confirmPasswordLabel")}
          </Label>
          <Input
            id="profile-confirm-password"
            {...errorProps("profile-confirm-password")}
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
            disabled={saving}
          />
        </div>
      )}

      {needsCurrentPassword && (
        <div className="flex flex-col gap-1.5">
          <Label
            htmlFor="profile-current-password"
            className="font-sans text-sm text-muted-foreground uppercase font-normal"
          >
            {t("currentPasswordLabel")}
          </Label>
          <Input
            id="profile-current-password"
            {...errorProps("profile-current-password")}
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
            required
            disabled={saving}
          />
          <p className="font-sans text-xs text-muted-foreground">
            {t("currentPasswordHint")}
          </p>
        </div>
      )}

      <div className="h-px bg-border" />

      <div className="flex flex-col gap-1.5">
        <span className="font-sans text-sm text-muted-foreground uppercase">
          {t("googleAccountLabel")}
        </span>
        {user.hasGoogleAccount ? (
          <span className="flex items-center gap-1.5 font-sans text-sm text-highlight">
            <Check size={14} />
            {t("googleAccountConnected")}
          </span>
        ) : (
          <GoogleSignInButton
            text="continue_with"
            onToken={handleGoogleLinkToken}
          />
        )}
        {googleLinked && (
          <span className="flex items-center gap-1.5 font-sans text-xs text-highlight">
            <Check size={14} />
            {t("saved")}
          </span>
        )}
        {googleLinkError && (
          <p className="text-xs text-destructive">{googleLinkError}</p>
        )}
      </div>

      <FieldError fieldId={error?.field ?? "profile"} error={error?.message} />

      <div className="mt-auto flex items-center justify-end gap-3">
        {saved && (
          <span className="flex items-center gap-1.5 font-sans text-xs text-highlight">
            <Check size={14} />
            {t("saved")}
          </span>
        )}
        <button
          type="submit"
          disabled={saving || !dirty}
          className="px-5 py-2 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:brightness-100"
        >
          {saving ? t("saving") : t("save")}
        </button>
      </div>
    </form>
  );
}

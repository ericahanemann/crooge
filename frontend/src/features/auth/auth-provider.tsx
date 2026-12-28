"use client";

import { useLocale } from "next-intl";
import {
  createContext,
  use,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { ApiError } from "@/lib/api-error";
import type {
  AuthUser,
  ColorTheme,
  Locale,
  SignupCategory,
  Theme,
  UpdateProfileInput,
} from "@/lib/types";
import { readCookie } from "@/lib/utils";
import {
  deleteAccountAction,
  googleSignInAction,
  linkGoogleAction,
  refreshSessionAction,
  signInAction,
  signOutAction,
  signUpAction,
  updatePasswordAction,
  updateProfileAction,
} from "./actions";

type AuthStatus = "authenticated" | "unauthenticated";

// keeps the httpOnly session cookies (`session.ts`) fresh well before the
// 15min access token expires, so Server Components reading them via
// `backendFetch` don't hit a stale token during a long-lived session
const SILENT_REFRESH_INTERVAL_MS = 10 * 60 * 1000;

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (
    name: string,
    email: string,
    password: string,
    categories?: SignupCategory[],
  ) => Promise<void>;
  logout: () => Promise<void>;
  /** Partial profile/preference update — see `UpdateProfileInput`. Throws `ApiError` on failure. */
  updateProfile: (input: UpdateProfileInput) => Promise<AuthUser>;
  /** Always ends this device's own session on success — see `updatePasswordAction`. Omit `currentPassword` only when setting a first password (`!user.hasPassword`). */
  changePassword: (
    currentPassword: string | undefined,
    newPassword: string,
  ) => Promise<void>;
  /** Permanently deletes the account. Omit `currentPassword` only for a Google-only account (`!user.hasPassword`). Always ends this device's session on success. */
  deleteAccount: (currentPassword: string | undefined) => Promise<void>;
  /**
   * Signs in (or signs up) with Google. Throws `ApiError` — a `409`
   * specifically means an account with this email already has a password
   * and refused to auto-link; the caller should direct the user to sign
   * in with it, then call `linkGoogleAccount`.
   */
  loginWithGoogle: (
    idToken: string,
    categories?: SignupCategory[],
  ) => Promise<AuthUser>;
  /** Links a Google account to the already-signed-in user — the completion step after a `loginWithGoogle` 409. */
  linkGoogleAccount: (idToken: string) => Promise<AuthUser>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Tracks the signed-in user for client-side UI (`UserAvatar`, `AuthGate`).
 * The actual session lives in httpOnly cookies set by Server Actions
 * (`actions.ts`) — this provider never holds a token, only calls those
 * actions and mirrors their result into React state.
 *
 * @prop initialUser - the server's `/me` result for this request, passed as
 *   an unawaited promise from the locale layout. Reading it with `use()`
 *   means the very first render already knows who's signed in, with no
 *   "loading" phase and no client round trip after hydration, while the
 *   server keeps rendering the page's own data in parallel instead of
 *   waiting on `/me` first. `proxy.ts` has already refreshed an expired
 *   token by the time this runs.
 */
export function AuthProvider({
  children,
  initialUser,
}: {
  children: React.ReactNode;
  initialUser: Promise<AuthUser | null>;
}) {
  const serverUser = use(initialUser);
  const [status, setStatus] = useState<AuthStatus>(
    serverUser ? "authenticated" : "unauthenticated",
  );
  const [user, setUser] = useState<AuthUser | null>(serverUser);
  // `router.refresh()` re-renders the layout with a fresh `/me`. Take it in,
  // or whatever the menu shows from it (the badge counts) would keep its
  // first value until the silent refresh below. Only for a user, not for
  // `null`: `getSessionUser` also gives `null` when the backend is down, and
  // that shouldn't sign anyone out mid-session.
  const [lastServerUser, setLastServerUser] = useState(serverUser);
  if (serverUser !== lastServerUser) {
    setLastServerUser(serverUser);
    if (serverUser && status === "authenticated") setUser(serverUser);
  }
  const locale = useLocale();

  useEffect(() => {
    if (status !== "authenticated") return;

    const interval = setInterval(async () => {
      const result = await refreshSessionAction();
      if (result.ok) {
        setUser(result.user);
      } else {
        setStatus("unauthenticated");
        setUser(null);
      }
    }, SILENT_REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [status]);

  const login = useCallback(async (email: string, password: string) => {
    const result = await signInAction(email, password);
    if (!result.ok) throw new ApiError(result.status, result.message);
    setUser(result.user);
    setStatus("authenticated");
    return result.user;
  }, []);

  const register = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      categories?: SignupCategory[],
    ) => {
      const result = await signUpAction(name, email, password, categories);
      if (!result.ok) throw new ApiError(result.status, result.message);
      await login(email, password);

      // Carry the visitor's deliberate, seconds-old choices up into the new
      // account rather than discarding them for the account's defaults —
      // the opposite direction of the "server wins" rule that applies once
      // an account already has stored preferences (see `signInAction`).
      // Best-effort: a failure here shouldn't surface as a signup failure.
      const theme = readCookie("theme") as Theme | null;
      const colorTheme = readCookie("color-theme") as ColorTheme | null;
      await updateProfileAction({
        // `routing.ts`'s `locales` is exactly ["en", "pt-BR"], so this is
        // never actually anything else — next-intl's `useLocale()` just
        // isn't typed narrower without a global `AppConfig` augmentation.
        locale: locale as Locale,
        ...(theme ? { theme } : {}),
        ...(colorTheme ? { colorTheme } : {}),
      }).catch(() => {});
    },
    [login, locale],
  );

  const logout = useCallback(async () => {
    await signOutAction();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const updateProfile = useCallback(async (input: UpdateProfileInput) => {
    const result = await updateProfileAction(input);
    if (!result.ok) {
      throw new ApiError(result.status, result.message, undefined, result.code);
    }
    setUser(result.user);
    return result.user;
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string | undefined, newPassword: string) => {
      const result = await updatePasswordAction({
        currentPassword,
        newPassword,
      });
      if (!result.ok) throw new ApiError(result.status, result.message);
      setUser(null);
      setStatus("unauthenticated");
    },
    [],
  );

  const deleteAccount = useCallback(
    async (currentPassword: string | undefined) => {
      const result = await deleteAccountAction({ currentPassword });
      if (!result.ok) throw new ApiError(result.status, result.message);
      setUser(null);
      setStatus("unauthenticated");
    },
    [],
  );

  const loginWithGoogle = useCallback(
    async (idToken: string, categories?: SignupCategory[]) => {
      const result = await googleSignInAction(idToken, categories);
      if (!result.ok) throw new ApiError(result.status, result.message);
      setUser(result.user);
      setStatus("authenticated");
      return result.user;
    },
    [],
  );

  const linkGoogleAccount = useCallback(async (idToken: string) => {
    const result = await linkGoogleAction(idToken);
    if (!result.ok) throw new ApiError(result.status, result.message);
    setUser(result.user);
    return result.user;
  }, []);

  const value = useMemo(
    () => ({
      status,
      user,
      login,
      register,
      logout,
      updateProfile,
      changePassword,
      deleteAccount,
      loginWithGoogle,
      linkGoogleAccount,
    }),
    [
      status,
      user,
      login,
      register,
      logout,
      updateProfile,
      changePassword,
      deleteAccount,
      loginWithGoogle,
      linkGoogleAccount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

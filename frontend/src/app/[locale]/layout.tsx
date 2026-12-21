import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { AuthProvider } from "@/components/auth/auth-provider";
import { getSessionUser } from "@/lib/data";

/**
 * wraps every page under `[locale]` (both the `(app)` and `(auth)` groups) in
 * `NextIntlClientProvider`, making `useTranslations()` available to client components
 *
 * server components instead call `getTranslations()` directly and don't need this provider
 *
 * `getSessionUser()` is deliberately not awaited: `AuthProvider` unwraps the
 * promise with `use()`, so the page's own data fetches start at the same
 * time as `/me` instead of after it. A backend failure there degrades to
 * "signed out" (`AuthGate` then sends the user to sign in) rather than
 * crashing every page, sign-in included.
 */
export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  await params;
  const messages = await getMessages();

  return (
    <NextIntlClientProvider messages={messages}>
      <AuthProvider initialUser={getSessionUser().catch(() => null)}>
        {children}
      </AuthProvider>
    </NextIntlClientProvider>
  );
}

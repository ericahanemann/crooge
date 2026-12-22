import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { AuthProvider } from "@/features/auth/auth-provider";
import { getSessionUser } from "@/features/auth/queries";

// Open Graph wants territory-qualified locales with an underscore.
const OG_LOCALES: Record<string, string> = { en: "en_US", "pt-BR": "pt_BR" };

/**
 * Site-wide defaults in the visitor's language. Pages only set `title` (see
 * `pageMetadata` in `lib/metadata.ts`), so everything here reaches every
 * page: Next merges metadata per top-level key, and a page that set its own
 * `openGraph` would drop these fields instead of extending them.
 *
 * The preview image comes from the `app/opengraph-image.png` file convention.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });
  const description = t("description");

  return {
    title: { template: "%s · Crooge", default: "Crooge" },
    description,
    openGraph: {
      type: "website",
      siteName: "Crooge",
      title: "Crooge",
      description,
      locale: OG_LOCALES[locale] ?? OG_LOCALES.en,
    },
    twitter: { card: "summary_large_image" },
  };
}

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

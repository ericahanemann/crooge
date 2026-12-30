import { AuthGate } from "@/features/auth/auth-gate";

/**
 * bare flex shell for `/signin` and `/signup` — no sidebar/header, unlike `(app)`'s `AppLayout`
 *
 * already-authenticated users are redirected to `/` by `proxy.ts` before
 * render; `AuthGate` in "guest" mode does the same once a sign-in completes
 * on this page
 *
 * the shell is the page's `<main>`, like `(app)`'s: these pages have no
 * header or nav around the form, so all of it is the main content
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate mode="guest">
      <main className="flex flex-1">{children}</main>
    </AuthGate>
  );
}

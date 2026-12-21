import { AuthGate } from "@/components/common/auth-gate";

/**
 * bare flex shell for `/signin` and `/signup` — no sidebar/header, unlike `(app)`'s `AppLayout`
 *
 * already-authenticated users are redirected to `/` by `proxy.ts` before
 * render; `AuthGate` in "guest" mode does the same once a sign-in completes
 * on this page
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate mode="guest">
      <div className="flex flex-1">{children}</div>
    </AuthGate>
  );
}

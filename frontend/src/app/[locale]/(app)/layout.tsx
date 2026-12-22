import type { Metadata } from "next";
import { cookies } from "next/headers";
import { AuthGate } from "@/components/common/auth-gate";
import { MobileMenu } from "@/components/common/mobile-menu";
import { AppSidebar } from "@/components/common/sidebar";
import { SidebarProvider } from "@/components/common/sidebar-context";
import { SIDEBAR_COLLAPSED_COOKIE } from "@/lib/sidebar-cookie";

// Private, per-user pages: never meant for search results. Crawlers are
// redirected to sign-in before reaching them, so this is the safety net for
// the case where one gets through (a shared link opened while signed in by a
// preview bot that forwards cookies, a future change to the auth gate).
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * shell for all authenticated app pages (dashboard, monthly, credit cards) — sidebar +
 * mobile menu + main content slot
 *
 * `SidebarProvider` wraps everything so both `AppSidebar` (desktop) and `MobileMenu`
 * (mobile) can share the same collapsed/mobile-open state. not used by the `(auth)`
 * group, which has no sidebar
 *
 * signed-out visitors never reach this layout: `proxy.ts` redirects them to
 * /signin before render. `AuthGate` covers the session ending *after* load
 * (sign-out, a failed silent refresh)
 *
 * the collapsed state is read from its cookie here, on the server, so the
 * sidebar renders at its final width on the first paint
 */
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const defaultCollapsed =
    cookieStore.get(SIDEBAR_COLLAPSED_COOKIE)?.value === "true";

  return (
    <AuthGate mode="protected">
      <SidebarProvider defaultCollapsed={defaultCollapsed}>
        <AppSidebar />
        <MobileMenu />
        <main className="flex flex-col flex-1 overflow-hidden min-w-0">
          {children}
        </main>
      </SidebarProvider>
    </AuthGate>
  );
}

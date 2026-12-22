"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { SIDEBAR_COLLAPSED_COOKIE } from "@/lib/sidebar-cookie";

/**
 * @property collapsed - desktop sidebar width state, persisted to the `sidebar-collapsed` cookie.
 * @property mobileOpen - whether the full-screen `MobileMenu` overlay is open (separate from `collapsed`, mobile has no collapse state).
 */
interface SidebarContextValue {
  collapsed: boolean;
  toggle: () => void;
  mobileOpen: boolean;
  openMobile: () => void;
  closeMobile: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  collapsed: false,
  toggle: () => {},
  mobileOpen: false,
  openMobile: () => {},
  closeMobile: () => {},
});

/**
 * provides sidebar collapse + mobile-menu-open state to the whole app layout
 *
 * mounted once in the `(app)` layout, above both `AppSidebar` and `MobileMenu`.
 *
 * `defaultCollapsed` comes from the `sidebar-collapsed` cookie, read by the
 * `(app)` layout on the server — same idea as the `theme` cookie in the root
 * layout. The server and the first client render agree, so there's no
 * hydration mismatch and no expanded-then-collapsed jump on load (which
 * `localStorage`, readable only after mount, couldn't avoid).
 */
export function SidebarProvider({
  children,
  defaultCollapsed = false,
}: {
  children: React.ReactNode;
  defaultCollapsed?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggle = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      // biome-ignore lint/suspicious/noDocumentCookie: Cookie Store API not yet widely supported
      document.cookie = `${SIDEBAR_COLLAPSED_COOKIE}=${next};path=/;max-age=31536000;SameSite=Lax`;
      return next;
    });
  }, []);

  const openMobile = useCallback(() => setMobileOpen(true), []);
  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <SidebarContext.Provider
      value={{ collapsed, toggle, mobileOpen, openMobile, closeMobile }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

export const useSidebar = () => useContext(SidebarContext);

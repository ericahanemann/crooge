// Its own module rather than an export of `sidebar-context.tsx`: that file is
// "use client", and a Server Component importing a plain value from a client
// module gets a client reference, not the string. The `(app)` layout reads
// this cookie on the server; `SidebarProvider` writes it.
export const SIDEBAR_COLLAPSED_COOKIE = "sidebar-collapsed";

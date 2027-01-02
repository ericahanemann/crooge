<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Frontend — agent guide

Read the repo-wide guide first: `../AGENTS.md`.

## Mandatory before any UI change

- **Read `DESIGN.md` before you add, edit or remove anything visual.** It is the living source of truth for the design system: typography rules, colors, buttons, dialogs, layouts, and the reasoning behind them.
- **Update `DESIGN.md` in the same change** whenever you learn or decide something about how the UI should look or behave.
- **Read the brief, `../DESIGN.md`, before designing a new screen or changing the look.** It says how the product should feel, which references to take from and what to avoid, and lists open design questions. Design work goes through the craft skills, vendored in the repo (the routing table is in `../AGENTS.md`), with Penpot as the design tool.
- **Penpot mirrors this package.** In the file "crooge", the page "Guide" has the tokens (under the CSS names in `src/app/globals.css`) and the components, and every app page has a Penpot page with its states at 390, 768 and 1440 px. `../design-sync.json` records what both sides last agreed on. Code stays the source of truth: a change drawn in Penpot reaches the code as a reviewed diff (craft's `craft-sync` export). **When you change how a page looks or which states it has, update its boards and its `screens` entry in the same piece of work**; a changed token or component goes through `craft-sync`. If Penpot can't be reached, report the sync as pending.
- **Build it with `../.claude/skills/frontend-implementation/SKILL.md`.** It says which Vercel React rules to read for the code you touch, where this repo overrides them, and how the Lighthouse gate works.
- **Check the bundled Next.js docs** (`node_modules/next/dist/docs/`) before you rely on a Next.js API from memory. This version differs from older releases. For example, the middleware file is named `proxy.ts`.

## Stack

- **Next.js App Router** (React 19, React Compiler enabled, Turbopack), TypeScript, `@/*` → `src/*`.
- **Tailwind CSS 4**. Theme tokens are CSS variables in `src/app/globals.css`, including `--highlight` for the user-selectable accent color.
- **shadcn (`base-nova` style, Base UI primitives)** in `src/components/ui/`. Those files are vendored and excluded from linting. Icons come from **lucide-react**, never emoji.
- **next-intl** for i18n and localized routes, **next-themes** for light and dark mode. No charting library: the bills chart is hand-rolled server markup (see `DESIGN.md`, "Bills summary chart"), because recharts alone was ~40% of that page's JavaScript.
- **Biome** for lint and format, **Vitest + React Testing Library + MSW** for component and unit tests, **Playwright** for E2E.

## Commands (run inside `frontend/`)

```bash
npm run dev        # http://localhost:3000 (needs .env.local with NEXT_PUBLIC_API_URL and the backend running)
npm run lint       # biome check
npm run format     # biome format --write
npm test           # vitest run (component/unit tests)
npx vitest run src/features/<feature>/<file>.test.tsx   # one file
npm run test:e2e   # playwright: builds the app and boots a real backend + disposable Postgres (needs Docker; slow)
npm run typecheck  # tsc --noEmit (`next build` also typechecks)
npm run lighthouse # budgets in lighthouse/budgets.cjs, mobile and desktop. CI runs it when started by hand; locally it needs a production build and the test backend (see the skill)
```

Before you call a change done: `npm run lint && npm run typecheck && npm test`. Run the Playwright specs too when you change a user journey they cover. Then the Lighthouse workflow, started by hand on the pull request's branch, has to pass: until it does, the change is "implemented, Lighthouse pending". Never lower a budget in `lighthouse/budgets.cjs` to make it pass; that's the user's call.

## Layout

Code is organized **by feature**. `app/` only does routing, and shared code sits in a few layers underneath:

```
src/
  app/                 # routing only: pages, layouts, loading/error, metadata files
    [locale]/(app)/    #   signed-in pages (sidebar shell + AuthGate)
    [locale]/(auth)/   #   signin/signup (no sidebar)
  features/            # one folder per domain: its components, plus:
    <feature>/queries.ts   #   server-side reads (async Server Components call these), `server-only`
    <feature>/actions.ts   #   "use server" mutations (client components call these)
    auth/              #   session: AuthProvider/useAuth, AuthGate, the proxy's gate, sign-in/up, backend auth API
    shell/             #   the signed-in frame: sidebar, mobile menu, page header, avatar, preference toggles
    transactions/      #   add income/expense, edit dialog, row list, filters, expense form fields
    categories/        #   category picker, icons, starter set
    credit-cards/      #   cards/ (visual, selector, add/archive) and bills/ (bill cards, charts, pay early, a bill's transactions)
    monthly/           #   the monthly page's sections
    dashboard/         #   the headline, the cards, and which cell each card gets
    friends/           #   friend requests, the friends list, and the Friends page's sections
    savings/           #   envelopes: the savings page's two views, their dialogs, goal progress
    shared-expenses/   #   what friends owe each other: cards, pay/resend dialogs, the "share with friends" form fields
    profile/
  components/          # generic UI with no domain or session knowledge
    ui/                #   shadcn/Base UI primitives (vendored, unlinted)
    *.tsx              #   confirm-dialog, disclosure, hinted, money-input, month-bars, status-page-card
  server/              # server-only infrastructure: backend-fetch.ts, session.ts (httpOnly cookies)
  lib/                 # plain shared code, safe on either side:
    types.ts           #   hand-written mirror of backend response and input shapes
    limits.ts          #   mirror of backend input bounds
    api-error.ts       #   the backend's error shape as a class (thrown server-side, checked client-side)
    format.ts, utils.ts, color-themes.ts, metadata.ts, site.ts
  i18n/
    routing.ts         #   locales + localized pathnames
    localized-path.ts  #   canonical route + locale → URL path, without next/navigation (proxy, sitemap)
    messages/en.json, messages/pt-BR.json
  proxy.ts             # next-intl locale routing + server-side auth gate (Next's renamed "middleware")
tests/setup/           # vitest setup, MSW server, render-with-providers helper
e2e/                   # Playwright specs + helpers
```

**Import direction.** `app → features → components / server / lib / i18n`. Biome (`noRestrictedImports` in `biome.json`) fails the lint if shared code imports a feature or a route, or if a feature imports from `app/`. Features may import each other's files directly (credit cards reuse the transactions expense form, every feature uses `useAuth`), but never through an `index.ts` barrel: barrels defeat tree-shaking and slow Turbopack.

**Where a new file goes.** In the feature whose domain it belongs to, even when only one page uses it today. If it knows nothing about the domain or the session (a generic input, a layout primitive), it goes in `components/`. If it's pure logic or a type that more than one layer needs, it goes in `lib/`. Code that must never reach the browser (it reads cookies or calls the backend with the user's token) starts with `import "server-only"`, so a client import fails the build instead of leaking. Inside a feature, files stay flat until the folder gets hard to scan; then split it by subdomain, as `credit-cards/` is (`cards/`, `bills/`, with the shared `queries.ts`/`actions.ts` at the feature root). A component with a test is still a single file next to its `.test.tsx`, not a folder: a folder per component only pays off with an `index.ts` barrel, and barrels are out.

Tests sit next to the code they cover (`foo.tsx` → `foo.test.tsx`).

## How data flows

- **Reads:** async Server Components call the `queries.ts` of the feature that owns the data, which go through `backendFetch`/`backendFetchJson` (`src/server/backend-fetch.ts`). The exception is the auth feature: its reads, its actions and the proxy call the backend's auth endpoints through `features/auth/api.ts`, whose functions take the token as an argument instead of reading the cookie. The proxy can't use `cookies()`, and the auth actions set and clear the session cookies themselves. The browser never calls the backend directly. Authentication is an httpOnly `access_token` cookie on the Next.js domain, forwarded as a `Bearer` header.
- **Auth gate:** runs on the server, in `proxy.ts` (`src/features/auth/auth-proxy.ts`), before anything renders. It refreshes an expired access token from the refresh token, redirects signed-out visitors from app pages to `/signin`, and redirects signed-in users away from `/signin`/`/signup`. The locale layout passes the server's `/me` result to `AuthProvider` as a promise, so the first render already knows the user: never gate a first render on a client-side round trip. `AuthGate` only handles the session ending or starting after load (sign-out, a failed silent refresh, a completed sign-in). If the backend rejects a token mid-render, `backendFetch` still redirects to `/signin`.
- **Writes:** client components call Server Actions in the owning feature's `actions.ts`. Actions return a result object (`{ ok: true, … } | { ok: false, code, message }`) instead of throwing, and map backend status codes and `code`s to cases the UI can show. After a successful mutation, the component calls `router.refresh()`. Submit inside `useTransition`'s `startTransition`, not with a hand-kept `submitting` flag, and wrap the call in `attempt` (`src/lib/attempt.ts`): in a transition, a lost connection would otherwise replace the page with its error screen.
- **Form state:** put a dialog's fields in a component inside `DialogContent`, which Base UI only mounts while the dialog is open. Fields start from props with `useState`, and closing resets them. Don't copy props into state with an effect, or write a `resetForm`. `AddExpenseForm` and `EditTransactionForm` are the examples.
- **Streaming:** a page resolves only cheap inputs (search params, translations) and renders its header right away. Each data section fetches its own data inside its own `<Suspense>` with a matching skeleton. `app/[locale]/(app)/monthly/page.tsx` is the reference implementation. Use React `cache()` for data that several sections of one render need.
- **Except the largest element.** The section that holds a page's largest element (on Monthly, the balance) renders outside every `<Suspense>`, a route's `loading.tsx` included, so it comes in the first HTML. React shows a boundary that resolves after the first paint no sooner than 300ms later, so a streamed headline paints late whenever its data loses a race of a few milliseconds, and Lighthouse then counts every script loaded meanwhile against LCP. Such a page has no `loading.tsx`; the signed-in pages that do have one share `PageLoading` (`features/shell/page-loading.tsx`) unless they draw their own.
- **URL state:** month, search, filters and page size live in search params (`?month=YYYY-MM`, `?q=`, …), not client state. Validate them and fall back to defaults silently.
- **New backend endpoint or changed response:** update `types.ts` (and `limits.ts` for bounds), then add or adjust the function in the feature's `queries.ts` or `actions.ts`.

## Component rules

- **Minimize `"use client"`.** Before you mark a component as client, ask whether all of it needs interactivity or only a small part. If only a part, extract just that part into a client component. Containers, sidebars and layout shells stay Server Components. Pass pre-rendered JSX (`React.ReactNode`) from server to client components, never component references or functions.
- **Load dialogs on demand** with `useLazyDialog` (`src/components/use-lazy-dialog.ts`), as the savings and friends pages do: forms are most of a page's own JavaScript, and most visits never open one. Preload on pointer enter and focus, and pass `whenIdle` for a page's main actions (and `ConfirmDialog`, which is tiny), so they open at once on a slow connection too. A single static import anywhere in the route undoes it, also from a server component the page imports with `next/dynamic`, so check the scripts the built page downloads.
- **Name repeated buttons after their row.** An icon button, or one that shows up once per row, says which one it is to a screen reader: `aria-labelledby` with its own id and the row's title ("Edit Groceries", as in `TransactionRowList`), or the name in its `aria-label`.
- **No hardcoded user-facing text.** Every string goes in **both** `src/i18n/messages/en.json` and `src/i18n/messages/pt-BR.json`, under the matching key. Use `getTranslations` in async Server Components and `useTranslations` elsewhere. Format dates and month names with locale-aware `Intl`/`toLocaleString`, and money with the helpers in `src/lib/format.ts`, using the user's currency.
- **Links and navigation** use `Link`, `redirect` and `useRouter` from `@/i18n/navigation` with the canonical path (e.g. `"/monthly"`), never a hardcoded localized URL. A new route also needs an entry in `pathnames` in `src/i18n/routing.ts` with a slug for each locale. Outside components and server actions (the proxy, metadata routes like the sitemap, plain helpers), build a URL with `localizedPath` from `src/i18n/localized-path.ts`: the `@/i18n/navigation` helpers pull in `next/navigation`, which only loads inside Next.
- **Reuse before you build.** Shared building blocks already exist for dialogs, confirm dialogs, money inputs, category pickers, segmented controls and transaction rows. `DESIGN.md` names them and says when to use each one.
- **Must work on touch and mobile.** Primary actions never depend on hover. Check every layout below the `lg` and `sm` breakpoints.
- **Every page sets its tab title** with `export const generateMetadata = pageMetadata("<key>")` from `src/lib/metadata.ts`, with the title under `metadata.titles` in both message files, in normal case ("Monthly", not the uppercase on-page heading). The `[locale]` layout adds " · Crooge" and owns `description` and `openGraph`. Don't set those in a page: Next replaces a top-level metadata key a page sets instead of merging it, so the page would lose the shared preview image.
- **Search engines only see signed-out pages.** Everything under `(app)` is `noindex`. A new page a signed-out visitor can reach goes in `INDEXABLE_PATHS` (`src/lib/metadata.ts`), which adds it to the sitemap, and passes `canonicalPath` to `pageMetadata`. Absolute URLs come from `SITE_URL` (`src/lib/site.ts`), which production must set at build time.
- Don't edit files in `src/components/ui/` by hand unless you need to adapt a primitive to the design tokens. In that case, record it in `DESIGN.md`.

## Testing

Read `../.claude/skills/nextjs-frontend-testing/SKILL.md` before writing tests. The essentials:

- Test what the user sees and does: query by role and label text, interact with `@testing-library/user-event`, and avoid asserting on implementation details.
- Use `render` from `tests/setup/test-utils.tsx`, which wraps components in the next-intl (English messages) and theme providers.
- Mock network calls with MSW (`tests/setup/msw-server.ts`). Unhandled requests fail the test. For server action tests, mock `@/server/session` and `@/i18n/navigation` as the existing `features/*/actions.test.ts` files do. Any test whose imports reach `@/i18n/navigation` must mock it: next-intl's navigation imports `next/navigation`, which Vitest can't resolve ("Cannot find module …/next/navigation"). `server-only` resolves to an empty module under Vitest (`vitest.config.mts`), so server modules import normally in tests.
- Import `describe`/`it`/`expect` from `vitest` explicitly (globals are off).
- Async Server Components and multi-page journeys (auth, create → see it listed) belong in Playwright (`e2e/`). Use the helpers in `e2e/helpers.ts`, such as signing up a fresh user.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

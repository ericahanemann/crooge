# Crooge — Design System

## Brand

- **Name:** Crooge (from "Scrooge")
- **Tagline:** Get croogy. Control your finances.
- **Tone:** Playful but minimal. Not childish — confident and fun. Think Monzo meets a bento box.

### Logo assets

Two files, and only these two, for every logo drawn inside the UI:

- **`public/crooge-logo.svg`** — the full logo: cow + "CROOGE" wordmark, already combined into one asset. Use it anywhere the wordmark fits (sidebar expanded, mobile menu header, auth pages).
- **`public/cow-icon.svg`** — the cow mark alone. Use it only where the wordmark doesn't fit (sidebar collapsed).

Never rebuild the full logo by putting the cow icon next to a separate wordmark image — that's how it used to work, with a wordmark-only `public/logo.svg`, and that file has been deleted. One place, one `<Image>`.

Both files are solid-white fills, so both always carry `className="invert dark:invert-0"` — black on light backgrounds, white on dark.

**Sizing.** Neither file is square, and the `width`/`height` passed to `next/image` must keep the file's own aspect ratio, or the mark letterboxes inside dead space in its layout box:

- `crooge-logo.svg` — `1951×763`, ratio **2.557**
- `cow-icon.svg` — `706×543`, ratio **1.300**

`crooge-logo.svg` additionally carries empty padding above and below its artwork (its viewBox is `0 0 1951 763`, but the drawing only spans y 119–662), so **the visible mark is only ~71% of whatever height you give it** — a `height=56` box draws a 40px-tall logo. Budget for that when sizing it against neighbouring text; `cow-icon.svg` has no such padding and fills its box.

| Place | Asset | Box | Visible mark height |
|-------|-------|-----|---------------------|
| Sidebar collapsed | `cow-icon.svg` | `35×27` | 27 |
| Sidebar expanded | `crooge-logo.svg` | `143×56` | 40 |
| Mobile menu header | `crooge-logo.svg` | `159×62` | 44 |
| Auth pages | `crooge-logo.svg` | `159×62` | 44 |

The collapsed cow is deliberately *smaller* than the cow inside the expanded logo (27 vs 40), so it doesn't crowd the `w-14` rail — the mark does shrink slightly when the sidebar collapses, and that's the intended look, not a mismatch to "fix".

`alt="Crooge"` on every one of them — since the full logo is now a single image, there's no longer a decorative `alt=""` half to pair with a labelled one.

### Browser icons and link previews

Rasterized from the two files above. The UI never uses them:

| File | What it's for | Look |
|------|---------------|------|
| `src/app/icon.svg`, `src/app/favicon.ico` (16/32/48) | browser tab | white cow on a `#0a0a0a` rounded square, cow at 78% width |
| `src/app/apple-icon.png` (180) | iOS home screen | white cow on a full-bleed `#0a0a0a` square, 62% width (iOS rounds the corners) |
| `public/icon-192.png`, `public/icon-512.png` | web manifest (Android install), `any` and `maskable` | full-bleed `#0a0a0a` square, cow at 60% width so it stays inside the maskable safe zone (a centered circle 80% across) |
| `src/app/[locale]/opengraph-image.png` (1200×630) | link previews (WhatsApp, Slack, X…) | the dark auth brand card: `#0a0a0a`, inverted cow pattern at 10%, white `crooge-logo.svg` centered at 620px wide |

The tab icon always has its dark tile: the bare cow is white on transparent, so it would vanish on a light tab strip, and an SVG favicon can't follow the app's theme cookie. `#0a0a0a` is the dark `--background`. The cow stays white, not the pink accent, because users can change the accent.

The preview image sits in `[locale]`, not `app/`, on purpose: the `[locale]` layout sets `openGraph`, and Next replaces a parent's `openGraph` (image included) instead of merging into it, so an image file one level up gets dropped. Its alt text is `opengraph-image.alt.txt` next to it.

To regenerate after a logo change, compose the same layers with `sharp` (already installed through Next) and keep the sizes and ratios above.

## Typography

| Font | Variable | Use | Rule |
|------|----------|-----|------|
| Karantina | `font-karantina` | Titles, nav labels, highlights, any prominent text | **ALWAYS UPPERCASE. No exceptions.** |
| Nunito Sans | `font-sans` | Body copy, descriptions, data values, helper text | Normal casing |

### Karantina usage rules
- **Always uppercase** — no mixed case, ever
- **Tracking:** `tracking-wide` — Karantina is a condensed display font; `tracking-widest` is too spaced out, `tracking-wide` (0.025em) is the right amount
- **Nav labels and all card labels:** `text-2xl tracking-wide` — Karantina renders visually smaller than most fonts at the same size; always size up significantly. All Karantina text in cards, stat labels, section titles, and category names uses `text-2xl`.
- **Page titles (in header bar):** `text-5xl tracking-wide`
- **Avoid anything below `text-2xl`** for Karantina — it becomes illegible due to its condensed proportions. Exception: "EN"/"PT" locale labels (`text-base`) since they're only 2 characters.
- **Buttons:** `text-2xl` — same floor as everything else. (Previously `text-xl` as a documented exception; bumped to `text-2xl` to read as a proper CTA instead of blending into secondary text — see Buttons section.)

### Nunito Sans usage rules
- Normal casing
- Data/number values in cards: semibold, larger size
- Helper text: `text-sm text-muted-foreground`
- **A card's main figure goes in `BigAmount`** (`src/components/big-amount.tsx`): `text-5xl`, or as large as the card allows. The size comes from the card's width and the amount's length in CSS, so a long amount shrinks instead of running past the card. Money never wraps and is never cut.

## Layout

- **Structure:** Fixed sidebar (`w-56` expanded / `w-14` collapsed, left) + flex-col content area (`flex-1`, right)
- **Content area:** `<main className="flex flex-col flex-1 overflow-hidden min-w-0">`
- **Page structure:** Each page wraps its content in `<div className="flex flex-col flex-1 overflow-hidden">` with a `<PageHeader>` at the top and `<div className="flex-1 overflow-auto p-4 sm:p-7">` for the scrollable body (16px margins on phones, 28px from `sm` up)
- **Card style:** Bento box grid — asymmetric tiles, varied sizes, tight gutters
- **Density:** The app was originally designed on a large external monitor and read as oversized on laptop screens (too little visible without scrolling). First attempt was a global root-font-size media query in `globals.css` — reverted, it didn't reliably apply. Second attempt shrank every font size and padding directly in components — reverted too, it went too far and text became hard to read (Tailwind's text scale has no step between e.g. `text-4xl` and `text-5xl`, so "one size down" is a bigger jump than it looks).

  Landed on a middle ground: **tighten spacing/layout (padding, gaps, sidebar width) to genuine midpoints between the original and the over-shrunk pass, but leave font sizes mostly at their original size.** Font size is what makes things feel "too small" perceptually — spacing is what actually reclaims screen space — so spacing took the cut and text didn't. Where a value could land on a real intermediate Tailwind token (e.g. sidebar `w-60`→`w-52` became `w-56`; page padding `p-8`→`p-6` became `p-7`), use it. Where two sizes are adjacent on the scale with nothing between them, prefer the original (larger) value over introducing an arbitrary in-between value.

## Page Header

Every page has a `<PageHeader title="PAGE NAME" />` that renders a single row:
- **Left:** Page title in Karantina `text-5xl tracking-wide` (`text-4xl` on phones)
- **Right (left to right):** `<LanguageToggle />` → `<ColorThemeToggle />` → `<ThemeToggle />` → `<UserAvatar />`. Below `lg`: the compact avatar, then the burger button
- Bottom border: `border-b border-border`
- Padding: `px-7 py-5` — tightened from `py-7` to reclaim vertical space on laptop screens. The sidebar's logo block (`h-24`, 96px) is calibrated to this: `py-5` (20px) + 56px expanded logo = 96px.

## Mobile Navigation

Below `lg` (1024px), the sidebar is hidden (`hidden lg:flex` on `SidebarShell`). A **burger menu button** appears in the `PageHeader` on the right, after the avatar. Tapping it opens a full-screen overlay (`MobileMenu`) that covers the entire viewport.

The mobile menu overlay:
- **Header:** full Crooge logo on the left + X close button on the right, same `py-5 border-b` as the desktop page header. `public/crooge-logo.svg` at `width=159 height=62` — same asset as the sidebar's expanded logo, scaled up to match this header's larger type. See Logo assets.
- **Nav links:** Full-width rows with icon + Karantina label. Same active/inactive states as desktop (`bg-muted text-foreground` / `text-muted-foreground`). Sub-links (e.g. under Credit Cards) are always expanded and indented to align with the parent label (`pl-16`)
- **Footer:** LanguageToggle, ColorThemeToggle and ThemeToggle — the 3 icons that are hidden from the page header on mobile. The avatar isn't here: it stays in the page header
- **Closing:** X button, tapping any nav link, or pressing Escape
- **Accessibility:** `role="dialog" aria-modal="true"`, focus trap (Tab cycles within menu), body scroll locked while open, focus moves to X button on open

On mobile, the `PageHeader` shows only the burger button + page title. The 4 action icons are hidden (`hidden lg:flex`).

## Sidebar

- **Server component** (`AppSidebar`). Client parts are extracted to minimize "use client" surface:
  - `SidebarProvider` — context for collapsed + mobile-open state; `defaultCollapsed` comes from the `(app)` layout
  - `SidebarShell` — animated width wrapper, logo switcher, toggle button host
  - `SidebarToggle` — collapse/expand icon button at sidebar bottom
  - `NavLink`, `NavGroup`, `NavSubLink` — all client (need `usePathname` + `useSidebar`)
- **Collapsible:** `w-56` expanded ↔ `w-14` collapsed, `transition-[width] duration-300`.
  - State persisted in the `sidebar-collapsed` cookie, read server-side by the `(app)` layout so the sidebar paints at its final width (same no-flash approach as the `theme` cookie). `localStorage` can only be read after mount, which made a collapsed sidebar visibly expand then shrink on every load.
  - Toggle button at bottom uses `PanelLeftClose` / `PanelLeftOpen` icons (Lucide).
- **Collapsed logo:** `public/cow-icon.svg` (`width=35 height=27`) — kept small so it doesn't crowd the `w-14` rail. **Expanded logo:** `public/crooge-logo.svg` (`width=143 height=56`) — a single image, cow and wordmark together. See Logo assets for how those boxes relate to the drawn size.
- **The logo links to the dashboard** (`/`) in both states — wrapped in the i18n `Link` with `className="flex cursor-pointer"` (`flex` so the anchor adds no line-height above the image; `cursor-pointer` stated explicitly, matching how every other clickable in the app declares it rather than leaning on the browser default). The image's `alt="Crooge"` is the link's accessible name. No hover treatment — the logo is a wayfinding affordance, not a button.
- **Logo block height is fixed at `h-24` (96px) with `flex items-center`,** not driven by whichever logo is showing. The two logos are different heights (56 vs 27), so letting the block size to its content pushed the whole nav ~29px up the moment the sidebar collapsed. A constant-height block means **nav rows keep the same vertical position through a collapse** — only their width animates. 96px is what the expanded state computes to with the tightened header padding (`py-5` (20px) + 56px logo), so the header and sidebar content start at the same height; the collapsed cow just centres in the taller box.
- **Nav row heights must match across collapse for the same reason.** `NavLink` gets this for free: its label span stays in flow when collapsed (`max-w-0 overflow-hidden` kills the width, not the 32px line box), so the row is the same height either way. `NavGroup`'s collapsed branch is a *separate* icon-only element with no label span, so it has to be pinned explicitly — `h-12` (48px), matching the expanded row's `py-2` + 32px line box. Without it the group row was 37px and everything below it sat 11px high when collapsed. Any future nav row that renders different children per state needs the same treatment.
- **Collapsed nav items:** icon only, centered (`justify-center px-0`), same row height as expanded (see above). Label span fades with `transition-[opacity,max-width] duration-200`. Tooltip appears to the right on hover (absolute, `left-full ml-2 z-50`, styled `bg-card border border-border shadow-md font-karantina text-xl`). Tooltip is only rendered when collapsed.
- **NavGroup opens on its own pages** and is closed everywhere else, so the sidebar always shows which page this is. It opens on getting to one of them and closes on leaving; in between, the user can open and close it, and that lasts until then.
- **NavGroup when collapsed:** renders as a Link to the first sub-link, icon only, tooltip shows the group label. Sub-links are hidden.
- Nav items: icon (Lucide `size={17} strokeWidth={1.5}`) + label `font-karantina text-2xl tracking-wide`
- Active state: `bg-muted text-foreground`; inactive: `text-muted-foreground`

## User Avatar

Component: `<UserAvatar compact={false} />` — no `name`/`initials`/`src` props; reads the signed-in user from `useAuth()` itself (only rendered inside the `(app)` group, which `AuthGate` already guarantees is authenticated). Renders `user.avatarUrl` as a plain `<img>` (not `next/image` — Google's picture URL isn't a known-ahead-of-time domain `next/image` could be configured for) filling the circle (`size-full object-cover`) when set, falling back to initials otherwise. There's no way to set this by hand — see "Google Sign-In" below for how/when it gets filled in.
- Renders as a clickable chip: `border border-border rounded-lg px-3 py-1.5` with a dropdown menu. `compact` (mobile `PageHeader`) drops the border/padding/name label down to a bare icon-only circle.
- Initials fallback: `font-karantina text-xl leading-none` inside a `size-8 rounded-full bg-highlight/15` circle (`getInitials()`, `src/lib/utils.ts`)
- Shows first name only next to the avatar: `font-karantina text-xl tracking-wide uppercase text-foreground`
- Name is always uppercase (Karantina rule)
- Dropdown items: "My profile" / "Meu perfil" (links to `/profile` — see Profile Page) and "Sign out" / "Sair" — translated via `user` namespace. The "My profile" `Menu.Item` uses Base UI's `render` prop to render as the i18n `Link` rather than its own default element, same pattern as `DialogPrimitive.Close render={<Button .../>}` elsewhere.

## Profile Page

Route `/profile` (`/perfil` in pt-BR), reached only via the avatar dropdown's "My profile" link — **not** a sidebar nav item, same as every other app's account settings. Lives in the `(app)` route group, so it gets the sidebar/`AuthGate`/`PageHeader` shell for free. All three cards read/write through `useAuth()` (`AuthProvider`'s `updateProfile`/`changePassword`/`deleteAccount`), which calls `PATCH /api/v1/me`/`PATCH /api/v1/me/password`/`DELETE /api/v1/me` — there's no separate server-side data fetch for the page itself.

Three bento cards, `grid grid-cols-1 lg:grid-cols-2 gap-5`:

- **Profile card** (`ProfileCard`): name, email, password change, **and** Google account status, all in one form with one explicit SAVE button on the right (`flex justify-end` — the "saved" acknowledgment sits to its left, not the usual card-CTA full-width/left-aligned layout, since this is a settings form, not a bento card's primary action). Deliberately one card, not a separate security card/dialog — every field here shares the same `currentPassword` reauth and the same submit/error cycle, so splitting them would mean two re-implementations of that cycle instead of one. The Save button is disabled unless `name`/`email`/the new-password field actually differ from the signed-in user's current values — typing into `currentPassword`/`confirmPassword` alone doesn't enable it, since neither represents a change on its own.
  - Field order: NAME → EMAIL → a second section title ("CHANGE PASSWORD", same `font-karantina text-2xl tracking-wide uppercase` treatment as the card's own "PROFILE" heading, not a `border-t` divider — two sections of one card read better as two labeled groups than as a line-separated form) → NEW PASSWORD (always visible, optional, reuses the signup form's live password-requirements checklist — extracted to `PasswordRequirementsList`, `src/features/auth/password-requirements.tsx`, so both forms share one implementation; hint text below it is just "Changing it signs you out of every other device.", not an explanation that it's optional — leaving it blank already reads as "optional" from the empty field itself) → CONFIRM NEW PASSWORD (reveals once NEW PASSWORD has content) → CURRENT PASSWORD (reveals once *either* EMAIL changed *or* a new password is being set, **and the account has a password to confirm**). Current password is placed **last**, immediately above the error/Save row, rather than appearing the moment the user starts editing — so revealing it never pushes down a field the user is actively typing into (it only ever appears below whatever's already stable).
  - **No field here sets the avatar** — it's Google-only, see User Avatar above.
  - **A Google-only account (`!hasPassword`) never shows the CURRENT PASSWORD field at all** — there's nothing to confirm — and the section title/hint switch to "SET PASSWORD"/"Add a password so you can also sign in without Google. This signs you out of every other device." instead of "CHANGE PASSWORD". Same condition the backend applies server-side (`PATCH /api/v1/me`/`PATCH /api/v1/me/password` both skip the reauth check when `!hasPassword`), not just a frontend nicety.
  - Below the password section, a third row: **GOOGLE ACCOUNT** — "Connected" (`Check` icon, `text-highlight`) if linked, otherwise the real `GoogleSignInButton` (`text="continue_with"`, Google's neutral "Continue with Google" copy — this action is neither a sign-in nor a sign-up) wired to `linkGoogleAccount`. This is how a password-only account adds Google as a second sign-in method, and how the backend's `POST /api/v1/me/google` "password-required-to-link" refusal (see Google Sign-In below) gets completed once the user has proven their password by signing in normally.
  - On submit: `name`/`email` go through `updateProfile` first (if changed), then — only if a new password was entered — `changePassword` runs last, since it ends this device's session. Changing the password **always signs the device out** (the form redirects to `/signin` on success) — the backend additionally revokes every *other* session's refresh-token family, but this device re-authenticates too rather than offering a "stay signed in here" option.
- **Preferences card** (`PreferencesCard`): locale / theme / accent color / currency / savings-rate — every field applies **instantly on change**, no Save button, mirroring the header's `LanguageToggle`/`ThemeToggle`/`ColorThemeToggle` (same underlying `updateProfileAction`, deliberately duplicated here for discoverability). `savingsRate` is the one exception — a plain number input (0–100) that commits on blur, not every keystroke; this is a simpler substitute for a slider, since no slider primitive exists in `src/components/ui/` yet. Each field shows a brief `Check`-icon "saved" acknowledgment next to its label, auto-fading — the same pattern as dialogs' "keep adding" acknowledgment, but per-field instead of per-dialog. Every setter (`applyLocale`/`applyTheme`/`applyColorTheme`/`applyCurrency`/`commitSavingsRate`) no-ops when the picked value matches the current one — re-opening a `Select` and landing back on the already-active option, or clicking the segmented control's already-active side, fires no request and no "saved" flash. A change that can't be saved shows the generic error under its field (`role="alert"`, cleared by the next change), and the theme or accent already applied goes back to the saved one. The language is the exception to "instantly": the page switches only once it's saved, because switching reloads the page and an error arriving after that would be lost. Currency keeps its own, specific reasons.
  - **Currency is display-only** — changes formatting app-wide (`fmtCurrency(amount, currency)`), never converts a stored value. No hint text spells this out in the UI; it's covered here instead.
  - Accent color names are translated (`colorThemes` messages, shared with the header's palette). Locale/currency options are deliberately untranslated (same as `LanguageToggle`'s "EN"/"PT") — a language's own name is shown in itself, and currency codes/card-brand-style labels aren't UI copy.
- **Delete account card** (`DeleteAccountCard`): `lg:col-span-2` — spans the full grid width rather than sitting side-by-side with the other two, visually set apart as the one irreversible action on the page (`border-destructive/40`, `text-destructive` heading). A single "DELETE ACCOUNT" button, right-aligned (`flex justify-end`, matching `ProfileCard`'s save-button alignment), opens `ConfirmDialog` (same shared component "archive a credit card"/"delete a transaction" use), with a CURRENT PASSWORD field passed through `ConfirmDialog`'s `children` slot — skipped entirely for a Google-only account (`!hasPassword`), same reauth rule as everywhere else on this page. On confirm: `deleteAccount` (`DELETE /api/v1/me`), then redirect to `/signin` — there's no account left to stay signed into.

### Preference sync (cookies vs. account)

`theme`/`colorTheme` are account-scoped (`User.theme`/`colorTheme`), but the root layout still reads plain `theme`/`color-theme` cookies synchronously before first paint — a signed-out visitor has no account to read from, and a network round trip there would reintroduce the flash those cookies exist to avoid. So the cookies are a **write-through cache**, not replaced by the account field:
- A theme or accent click sets the cookie/DOM attribute immediately, then fires `useAuth().updateProfile` in the background — the UI never waits on it. The language waits (see `LanguageToggle` under Components & Icons). All three header toggles (`ThemeToggle`/`ColorThemeToggle`/`LanguageToggle`) go through this hook rather than calling `updateProfileAction` directly, so the account write also updates `AuthContext.user` — otherwise `PreferencesCard`'s matching controls, which read straight from `AuthContext`, kept showing the pre-change value until the next silent-refresh tick.
- On sign-in/silent-refresh, the account's stored value overwrites the cookie ("server wins" — don't let a borrowed device's cookie leak into your account).
- At signup, the opposite direction once: the visitor's just-picked cookie value is carried **up** into the new account (`AuthProvider.register()`), not discarded for the account's defaults.
- Locale follows the same "server wins at sign-in" rule, but navigates instead of just setting a cookie — `AuthSigninForm` pushes to the account's locale if it differs from the page's current one; next-intl's own `NEXT_LOCALE` cookie (read by `proxy.ts`) is what the header's `LanguageToggle` already relies on, unchanged.
- Google sign-in (below) is sign-in-or-sign-up in one call, so the frontend can't tell which direction to reconcile from the request alone — the backend's `POST /api/v1/sessions/google` response carries a `created` flag for exactly this: `true` → carry-up (same as signup, done server-side in `googleSignInAction` since account creation happens inside that one Server Action rather than a separate client effect); `false` → server wins (same as normal sign-in).

## Google Sign-In

"Sign in with Google" uses Google Identity Services (GIS) for the actual flow, but renders **this app's own button look**, not Google's rendered one — transparent background, `border border-border`, this app's own monochrome Google "G" icon (`google-icon.tsx`) + Karantina text, matching the pre-GIS button exactly (`text-foreground` follows the active theme automatically, same as every other icon/text in the app).

- **Security (unchanged):** the frontend only ever gets a signed Google ID token and hands it to the backend; verification (signature against Google's rotating public keys, `aud`/`iss`/expiry, `email_verified`) happens server-side (`google-auth-library`'s `OAuth2Client`, `backend/src/modules/auth/google-token.ts`) and never trusts anything client-side. Google only ever establishes identity — the backend still mints its own access/refresh token pair exactly like `POST /api/v1/sessions`, so Google is never itself the session.
- **How the custom look works:** `GoogleSignInButton` (`src/features/auth/google-sign-in-button.tsx`) renders two stacked layers inside one `relative` wrapper — a decorative `pointer-events-none` div underneath (the visible button: icon + text, `group-hover:bg-muted`) and the real GIS button on top, rendered fully transparent (`opacity-0`) and stretched to fill the wrapper (`[&_iframe]:!w-full [&_iframe]:!h-full`). Every click physically lands on the real, invisible GIS button — the decorative div never receives it — so the ID-token issuance and everything downstream of it is completely untouched; only the paint is custom. `text` (`signin_with`/`signup_with`/`continue_with`) still gets passed to GIS for the real button's own accessible name, but drives this app's own i18n label (`auth.google.*`) for the visible text instead of Google's.
  - **This deliberately steps outside Google's own branding guideline** (which calls for always showing their rendered button as-is) — acceptable for a personal app not distributed at scale under Google's API terms, not something to do carelessly in a commercial product.
  - No `@react-oauth/google`-style wrapper library — this app's whole auth model is its own `AuthProvider`/cookie session, which a wrapper assuming it owns the session would fight.
- The underlying GIS button is a managed iframe with a **fixed pixel width** (no percentage-width option) — a `ResizeObserver` on the wrapping div keeps its initial render sized to the available width, and the CSS `!w-full`/`!h-full` override on the iframe itself keeps it covering the full decorative button afterward (e.g. across a window resize).

**Account linking policy** (`POST /api/v1/sessions/google` — sign in or sign up in one call):
- No existing account with this email → creates one, `password: null`.
- Existing account with this email that's itself passwordless (created by a prior Google sign-in) → auto-links; safe, nothing could be relying on "knowing the password" for an account that doesn't have one.
- Existing account with this email that **has** a password → refuses (`409`), rather than silently attaching Google to it. This app's own signup never verifies email ownership, so an attacker could have pre-created an account under someone else's email with a password only they know; auto-linking a verified Google identity to it would hand the real owner into an account the attacker can still unlock. The 409's message directs the user to sign in with their password instead, then the Profile card's GOOGLE ACCOUNT row (`POST /api/v1/me/google`, authenticated) completes the link.

**A password-less account can always add a password later** from the Profile card (see above) — `hasPassword`/`hasGoogleAccount` on `GET /api/v1/me` are what both the frontend and the backend's own reauth checks key off of.

## Color Palette

Using shadcn's CSS variable system (neutral base). All in oklch.

- **Default mode: dark.** Light mode available via toggle (top-right). Preference persisted in a cookie (`theme=dark|light`) so the server can set the correct class before the page renders — no flash.
- Background: `bg-background`
- Card: `bg-card`
- Sidebar: `bg-card` with `border-r border-border`
- Destructive (losses): `--destructive` (red, already in shadcn). For text, icons and borders. A solid button uses `bg-destructive-fill`: in dark mode `--destructive` is too light for white text

### Brand identity: pink + white

Two primary brand colors: **pink** (highlight) and **white** (neutral/foreground). The brand mascot is a cow — lean into light, pastel pinks.

A `--highlight` CSS variable drives all accent/branding color. Defined in `:root` (default: a light pink of our own, lighter than Tailwind's pink-400) and overridden by `[data-color-theme]` attribute selectors on `<html>`. In Tailwind: `text-highlight`, `bg-highlight`, `bg-highlight/10` etc.

Color theme options (user-selectable via the Palette toggle in the header):

| Key | Color | oklch |
|-----|-------|-------|
| `pink` (default) | light pink (custom) | `oklch(77.034% 0.14569 1.964)` |
| `violet` | violet-500 | `oklch(0.67 0.22 293)` |
| `emerald` | emerald-400 | `oklch(0.71 0.17 163)` |
| `amber` | amber-400 | `oklch(0.77 0.17 70)` |
| `sky` | sky-400 | `oklch(0.70 0.14 232)` |

Theme preference persisted via `color-theme` cookie. Server reads it and sets `data-color-theme` on `<html>` before render — no flash.

**Uses `--highlight`:** category icon color (`text-highlight`) + icon bubble bg (`bg-highlight/10 rounded-lg`), the balance figure and income-this-month figure on the Balance card, income transaction amounts, Balance card's accent border (see Monthly page layout), every control's focus ring (see Focus), text selection background.
**In light mode, `text-highlight` is a darker shade** of the accent (`--highlight-text`), because the accents themselves have a contrast of 2.1 to 3.4 on white, too little to read. Fills, borders, bars and tints keep the real accent, and dark mode uses it for text too. Nothing to do at the call site: the class picks the right one. A new accent needs both values: take the lightest shade of the same hue with a contrast of 4.5 on `bg-highlight/15` over white. Text **on** a `bg-highlight` fill is `text-highlight-foreground` (near black in both modes), never `text-primary-foreground`, which turns white in light mode.
**Expense amounts:** `text-foreground` (neutral — no red).

### Scrollbar & text selection

- **Scrollbar:** thin (`8px`), neutral gray thumb on a transparent track, fully rounded. Colors are theme-aware via `--scrollbar-thumb` / `--scrollbar-thumb-hover` CSS variables (light: light gray `oklch(0.87 0 0)`, dark: dark gray `oklch(0.32 0 0)`) — same "subtle variation from the background" logic as `--border`. Applied globally via `scrollbar-width`/`scrollbar-color` (Firefox) and `::-webkit-scrollbar*` (Chromium/WebKit) in `globals.css`.
- **Text selection:** `::selection` uses `--highlight` as background with white foreground text, instead of the browser default blue.
- **Native form control chrome:** `color-scheme: light` on `:root` / `color-scheme: dark` on `.dark` (`globals.css`) — tells the browser to draw its own unstyled UI (a `type="date"` input's calendar-picker icon, autofill affordances, etc.) in a palette matching the active theme, instead of always assuming light mode. Without this, e.g. the date input's calendar icon renders black even in dark mode.

## Internationalisation (i18n)

- **Languages:** English (`en`, default) and Portuguese Brazil (`pt-BR`)
- **Detection:** Browser `Accept-Language` header via next-intl middleware. If language isn't EN or PT-BR, default is EN.
- **URL routing:** `/en/...` and `/pt-BR/...` — handled transparently by next-intl middleware
- **Localized pathnames:** route slugs differ per locale — `/en/monthly` becomes `/pt-BR/mensal`. Defined in `src/i18n/routing.ts` under `pathnames`. Internal link href is always the canonical key (e.g. `"/monthly"`); next-intl resolves the locale-specific URL automatically
- **Translation files:** `src/i18n/messages/en.json` and `src/i18n/messages/pt-BR.json`
- **Every UI string must have both EN and PT-BR translations.** No hardcoded strings in components.
- Server components use `useTranslations()` from `next-intl`; client components get messages via `NextIntlClientProvider` in the locale layout
- Language toggle: Globe icon button in the page header (right side, before theme toggle); opens a small dropdown with EN / PT options. For a signed-in user it saves first and switches after; if it can't be saved, the dropdown stays open, in the current language, with a one-line error under the options (`role="alert"`, `text-xs text-destructive`)
- Month names: use `toLocaleString(locale, { month: "long" })` — locale-aware, no translation entry needed

## Buttons

All buttons use Karantina: `font-karantina text-2xl tracking-wide uppercase`. No exceptions — this applies to primary, secondary, ghost, and inline action buttons alike.

Two solid variants, used for the main CTA in a bento card (e.g. "+ ADD INCOME", "+ ADD EXPENSE"). Pick one per card — don't mix within the same card:

Hover on both solid variants uses `brightness` (not `opacity`) — buttons should get *lighter* on hover, never darker/faded:

**Primary** — white bg (`bg-primary`/`text-primary-foreground` already resolve to white-on-dark in dark mode, dark-on-white in light mode). Used for the card that should feel like the "main" action on the page (e.g. Balance card's "+ ADD INCOME"):
```
w-full py-3 rounded-lg bg-primary text-primary-foreground font-karantina text-2xl tracking-wide uppercase hover:brightness-110 transition-[filter] outline-none focus-visible:ring-3 focus-visible:ring-highlight/50
```
The `outline-none focus-visible:ring-3 focus-visible:ring-highlight/50` at the end draws the same ring every control gets from `globals.css` (see Focus below). The existing Primary call sites keep it; a new one doesn't need it.

**Secondary** — same treatment as the sidebar's active nav link (`bg-muted text-foreground`), plus a border since it stands alone rather than inside a nav list. Theme-aware automatically (`--muted` swaps light/dark). Used for the card that should feel secondary (e.g. Spending card's "+ ADD EXPENSE"). Its bg is darker/more saturated than Primary's, so it needs a stronger brightness bump (`125` vs `110`) to read as "lighter" on hover:
```
w-full py-3 rounded-lg bg-muted text-foreground border border-border font-karantina text-2xl tracking-wide uppercase hover:brightness-125 transition-[filter]
```

Ghost/inline text button (used for lighter-weight actions like "VIEW DETAILS" in the credit card section):
```
flex items-center gap-1.5 font-karantina text-2xl tracking-wide uppercase text-muted-foreground hover:text-foreground transition-colors
```

### Focus

Every control shows keyboard focus the same way: a 3px ring in `--highlight` at 50%. `globals.css` draws it as the `:focus-visible` outline of every element, so a new button, link or option card gets it with no classes. It reads on the white Primary, on `--muted` and on the red Destructive alike, where shadcn's grey `--ring` almost disappeared.

- **Never put `outline-none` on a control** without drawing the same ring in its place (`focus-visible:ring-3 focus-visible:ring-highlight/50`, as the Primary buttons do). `Button` and `Checkbox` in `src/components/ui/` use this ring instead of shadcn's grey one: our change to the vendored primitives.
- **Menu items** (`Menu.Item`) show focus as their highlighted row (`data-highlighted:bg-muted`), not a ring: the arrow keys move one highlight through the list.
- **Fields keep shadcn's grey border and ring** (`Input`, the `Select` trigger, the savings-rate input), so a form's fields look alike. A text field takes focus on every click, not only from the keyboard, and an accent ring there would be loud.

## Components & Icons

- All UI primitives: shadcn (style: `base-nova`, Base UI under the hood)
- Icons: Lucide (`lucide-react`)
- No emoji in UI
- **Every control needs an accessible name.** Icon-only buttons get a translated `aria-label` (the header's theme/language/accent toggles, the burger). A `Select` trigger renders `<button role="combobox">`, and a combobox does *not* take its name from its visible text, so a dropdown that only shows its current value reads as an unnamed button: point the trigger's `aria-labelledby` at its visible label (`PreferencesCard`'s `Field` does this), or, in a form, make the label a `<label htmlFor>` for the trigger's `id` (the frequency, brand and category fields: `CategorySelect` takes that `id` as a required prop, so no caller can leave it out). With no visible label, give it a translated `aria-label` (`CardSelector`, whose value is the card's name). A field label is never a plain `<span>`.
- **An explanation goes in `Hinted`** (`src/components/hinted.tsx`), not on the card: a short text that shows on hover, keyboard focus or a tap, in the style of the month bars' tooltips. It's server-rendered markup, and the `hinted` variant in `globals.css` decides when it's visible. One inside another shows only its own. The page has to make sense without reading any of them. At the edge of the screen, use `align="start"` or `"end"` so the hint stays on it.
- **Links inside a sentence are always underlined** (`underline underline-offset-4`), not only on hover: the link's colour alone doesn't tell it apart from the text around it for someone who can't see the difference. The auth pages' "Don't have an account? Sign up" is the example. Links that stand on their own (nav, buttons, a card that is a link) don't need it.

## Dialogs

Used for the "Add Income" / "Add Expense" forms (triggered from the Balance/Spending card CTAs). Built on shadcn's Base UI-backed `Dialog`/`Select`/`Checkbox`/`Input` primitives in `src/components/ui/`, adapted to this project's tokens (floating panels use `bg-card border border-border shadow-lg`, not the shadcn-default `bg-popover`/ring treatment).

- **Shell:** `rounded-xl border border-border bg-card p-6 shadow-lg`, `gap-5` vertical rhythm between sections, `sm:max-w-xl` (wider than a typical shadcn dialog — these forms have side-by-side fields and, on Add Expense, two option cards that need breathing room). Backdrop: `bg-black/50`.
- **Header:** Title + close button on the same row — the title (`font-karantina text-3xl tracking-wide uppercase`, bumped up from the general `text-2xl` card-label floor since a dialog title is a bigger moment than a card label) sits at the top-left; the close `X` is absolutely positioned top-right (`top-4 right-4`), so it always reads as the same row without needing extra layout.
- **Field labels:** `font-sans text-sm text-muted-foreground uppercase`, matching the card secondary-label convention (e.g. "INCOME THIS MONTH"). Inline validation errors: `text-xs text-destructive` under the field, which also gets the red border and ring and is announced as invalid along with the message. Both come from `src/components/field-error.tsx`: spread `fieldErrorProps(id, error)` on the control and put `<FieldError fieldId={id} error={error} />` under it. Mark a field only when the error is about it: "Something went wrong" or a sign-in that failed marks none.
- **Reading amounts:** always `parseAmountInput` (`src/lib/utils.ts`), never `Number(...)`, which refuses the comma people type in Portuguese ("1500,50").
- **Amount fields:** always `MoneyInput` (`src/components/money-input.tsx`), never a hand-rolled `Input` + symbol span. It draws the user's currency symbol (`currencySymbol(user.currency)`, never a hardcoded `$`) inside the input's left edge, and widens the left padding for multi-character symbols (`pl-9` for "R$", `pl-6` for "$"/"€") so the typed value never overlaps the symbol.
- **Side-by-side fields:** fields with short, fixed-width values (amount, date, installment count) pair up in a `grid grid-cols-2 gap-3` row instead of stacking full-width. Fields that need more horizontal room to stay legible (description, category) always get their own full-width row.
- **Footer buttons:** New **auto-width** Primary/Secondary treatment for dialog footers — same Karantina `text-2xl tracking-wide uppercase` + `hover:brightness-110`/`125` convention as the full-width card CTAs, but `px-5 py-2` instead of `w-full py-3` (a dialog footer has two buttons side by side, so full-width doesn't apply). Exposed as `DialogPrimaryButton` / `DialogSecondaryButton` in `src/components/ui/dialog.tsx`. They go in a `DialogFooter`, which puts Cancel on the left and the main action on the right, in every dialog, `ConfirmDialog` included. Nothing else goes in it.
- **"Keep adding":** a checkbox on its own line above the footer, so a user doing rapid entry (e.g. bulk-adding transactions from a receipt) doesn't have to reopen the dialog. When checked, submitting clears `description`/`amount` (and `installments` count, for expenses) but **keeps** `date`, `category`, payment method/timing/frequency, and any custom categories added this session — those are the fields consecutive entries tend to share. The dialog stays open, refocuses the description field, and shows a brief inline acknowledgment (`Check` icon + "Added", auto-fades after ~1.5s). Unchecked (default), Add validates, submits, and closes.
- **Category picker:** `CategorySelect` (`src/features/categories/category-select.tsx`) — a `Select` listing category icon + Karantina `text-2xl uppercase` label (`size-6 rounded-md bg-highlight/10` icon bubble, smaller than the `size-9` used in the transactions list since it sits inline in a form row), plus a trailing "+" ghost icon button. Every category — the seeded starter set and anything the user creates — is the same kind of row, fetched from the backend; there's no built-in/custom split in the UI (see Categories below). Each dialog fetches the caller's categories, scoped to the relevant kind, on open.
  - **Add:** clicking "+" swaps the whole control (Select + "+") for an inline panel: a text input with confirm/cancel icon buttons, plus an icon grid below it (`grid grid-cols-8 gap-1` of `size-7` icon buttons over the curated set — see Categories) for picking the category's icon, defaulting to the generic `Tag`. Confirming creates the category server-side with both label and icon, and selects it immediately. A duplicate label shows an inline error and keeps the panel open.
  - **Rename/delete:** every row in the open dropdown gets small `Pencil`/`Trash2` icon buttons, revealed on hover/focus at the row's trailing edge — except the seeded "Other" category (one per kind), which only gets the pencil: it's the delete-protected fallback a deleted category's transactions get reassigned to, so there's always somewhere for them to land. Rename opens the same inline panel as "add" (pre-filled with the current label + icon) rather than editing in place inside the open listbox — nesting interactive controls inside a Base UI `Select`'s listbox risks the listbox's own keyboard handling (arrow nav, typeahead) fighting the nested controls. Delete is immediate, no confirmation step; if the deleted category was selected, the field clears.
  - **Selected-icon state** in the grid uses the same `border-highlight bg-highlight/10 text-highlight` treatment as the payment-method option cards elsewhere in this dialog — the one other place a grid of selectable visual options exists.
- **Segmented control:** `SegmentedControl` (`src/components/ui/segmented-control.tsx`) — hand-rolled pill toggle (not a Base UI primitive; a plain button group is simpler than fighting `toggle-group`/`tabs` APIs for a 2–3 option single-select). Style: `flex gap-1 rounded-lg bg-muted p-1`, active pill `bg-card text-foreground shadow-sm`, inactive `text-muted-foreground hover:text-foreground`. Used for Add Expense's timing (One-time / Installments / Recurring). Uses `text-xl` (not the usual `text-2xl` floor) because three long labels ("INSTALLMENTS", "RECURRING") must fit horizontally on mobile without wrapping.
- **Option cards** (payment method): Debit/Pix vs Credit is a bigger decision than timing and benefits from more explanation, so it's two side-by-side cards (`grid grid-cols-2 gap-3`) rather than a segmented-control pill — each is `rounded-lg border p-3` with an icon (`Wallet` / `CreditCard`), the Karantina `text-2xl uppercase` label, and a one-line `text-xs text-muted-foreground` explainer ("Straight from your balance" / "On your credit card") so the distinction is unambiguous. Selected state uses the `--highlight` accent (`border-highlight bg-highlight/10`, icon + label in `text-highlight`/`text-foreground`) instead of the segmented control's neutral `bg-card` — this is the one dialog control that gets the brand accent, since it's the most consequential choice in the form (it decides which balance the expense hits).
- **Frequency (recurring only):** a labeled `Select` (same primitive as the category picker, minus the "+" add affordance), not a segmented control — it's a plain either/or field like category, so it gets the standard field treatment (label above, `Select` below) rather than a pill toggle.
- **Add Expense fields by timing:** description always comes first, regardless of timing — the dialog autofocuses the description field, so the field order needs to match. One-time → description, then amount+date side by side, then category. Installments → description, then total amount + installment count side by side (live `≈ $X / month` helper text below, recalculated on every keystroke), then date+category side by side, stacked below `sm`: half a phone's width cuts a category's name to three letters and can't fit the icon grid. Recurring → frequency select (Monthly/Annual), then description, then amount+date side by side, then category. Payment method and timing are independent — both are always shown regardless of the other's value. Installment count is validated client-side to 2–120 (inline "Must be at least 2" / "Must be at most 120"), and description inputs cap at 200 characters via `maxLength` — both mirror the backend's request bounds (`src/lib/limits.ts`), so an out-of-range value gets a specific message instead of the generic "Something went wrong".
- **Shared field rendering:** the payment-method picker + timing `SegmentedControl` + the three per-timing field blocks above are pulled out into `ExpenseFormFields` (`src/features/transactions/expense-form-fields.tsx`) — a presentational component taking every value/setter as props, no state of its own — so `AddExpenseDialog` (monthly page) and `AddCardExpenseDialog` (credit card page, see below) can't drift out of sync the way they did before (the credit card dialog used to be hardcoded to a one-time purchase with no timing choice at all). Each caller passes an `idPrefix` so their rendered field ids never collide if both happen to be mounted at once. `showPaymentMethod={false}` hides the picker entirely for a caller that already knows the payment method (the credit card page: always credit, nothing to choose).
- **Share with friends** (`ShareFields` + `useShareForm`, `src/features/shared-expenses/`): the last block of the expense fields in all three expense dialogs. A dropdown section (`Disclosure`, below), not a checkbox: picking someone is already what shares the expense, so a switch in front of the list would only be one more thing to set.
  - **Folded** (always, at first): a `rounded-lg border border-border` row with a `Users` icon and "SHARE WITH FRIENDS" in `text-xl`, a step below the usual Karantina floor: it's an optional extra, so it shouldn't outweigh the fields above it. Once someone is picked, the icon turns `text-highlight` and a second line says who and how much ("Ana, Bia · R$66,66"), so there's no need to open it to know.
  - **Open:** the friends, each with an amount field at the row's end once picked, and "Your part" with what's left for the user, `text-destructive` when the shares go over the total. The friends are loaded when it's first opened, behind skeleton rows. Someone without friends gets a link to the Friends page instead.
  - **Equal by default:** amounts follow the total and the people picked until the user types one. SPLIT EQUALLY only shows after that, to go back.
  - A friend who can't be picked or changed stays in the list, disabled, with the reason under their name (already paid, another currency, no longer a friend).
  - Problems only show after trying to submit, which also opens the section.
  - Hidden for recurring expenses. If friends were already picked, a line says why the section is gone, and they come back if the timing changes back.
  - **Little helper text.** Only for an effect nobody would expect: editing an installment's shares also changes the later unpaid ones. When adding, "Your part" already shows that the amounts are for the whole purchase.
- **Disclosure** (`src/components/disclosure.tsx`): any section folded behind its title, on Base UI's `Collapsible`, with a chevron and a short height animation (off with reduced motion). Used here and for UPCOMING / PAID on the Friends page.
- **Dialogs that change a list close with it:** `ConfirmDialog` and the Friends page dialogs submit in a transition (`useTransition`) that also holds `router.refresh()`, so the dialog stays, with its button disabled, until the updated list is ready. Closing first would leave the row that was just paid or deleted there to be clicked again.
- **Tall dialogs scroll inside themselves** (`max-h-[calc(100dvh-2rem)] overflow-y-auto` on `DialogContent`, our change to the vendored primitive), so the footer buttons stay reachable on a phone. They never scroll sideways: the content column is `minmax(0,1fr)`.
- **Backend-integrated:** submission `POST`s to `/transactions`, then calls `router.refresh()` on success so the new transaction and updated totals appear immediately.
- **Add Card Expense / Pay Bill** (`src/features/credit-cards/bills/add-card-expense-dialog.tsx`, one component for both, triggered from the credit card page): a `SegmentedControl` (EXPENSE / PAYMENT) picks the mode. EXPENSE renders `ExpenseFormFields` with `showPaymentMethod={false}` (payment method is always credit — nothing to pick on a credit card's own page) and the card's id passed as a fixed `creditCardId`, not a selectable field — same timing options (one-time/installments/recurring) as the monthly page's Add Expense dialog. PAYMENT is a simpler amount+date pair, paying down the bill directly rather than creating a transaction. "Keep adding" (same checkbox/behavior as `AddExpenseDialog`: clears description/amount/installments, keeps timing/date/category, flashes "Added") only shows in EXPENSE mode — paying a bill is a one-off action, so PAYMENT mode renders an empty spacer in its place to keep the buttons right-aligned either way.
- **Anticipate payment** (`src/features/credit-cards/bills/pay-early-dialog.tsx`): a row per future bill to pick, then the amount. Without future bills, the dialog has no form: one muted line says there's nothing to anticipate and what makes a bill show up here.
- **Add / Edit Credit Card** (`src/features/credit-cards/cards/add-credit-card-dialog.tsx`, one component for both): name (full-width row) → brand `Select` (VISA/MASTERCARD/AMEX/ELO, raw uppercase values — brand names aren't translated, same as `CardVisual`) + limit side by side → closing day + due day (1–28) side by side. No "keep adding" — creating/editing a card is a one-off, not rapid entry.
  - **Add mode** (no `card` prop, `POST`s to `/credit-cards`): two trigger variants via a `variant` prop: `"primary"` — an auto-width Karantina CTA (`addCard` i18n key, "+ ADD NEW CARD"), shown centered below "no cards yet" when the user has zero cards (`NoCards`, `src/features/credit-cards/cards/no-cards.tsx`, the empty state of both credit card pages); `"icon"` — a compact `size-10` square icon button (`Plus`), placed next to `CardSelector` in `CardShowcase` for adding another card once one already exists.
  - **Edit mode** (`card` prop passed, `PATCH`s to `/credit-cards/:id`): fields prefill from `card`, title/submit label switch to their edit strings (`editTitle`, `save`), and the trigger is always a compact `size-10` icon button (`Pencil`) — placed in `CardShowcase` between `CardSelector` and the archive button (`[Selector] [Pencil] [Archive] [Plus]`), editing whichever card is currently selected. On mobile that header row doesn't fit a fixed `w-48` selector plus three `size-10` buttons, so below `sm` the selector is `min-w-0 flex-1` (it takes whatever width the buttons leave and truncates the card name), the row gap drops to `gap-2`, and the info column is `min-w-0` so the row can never push it (and the dividers/limit progress bar under it) past the card's edge. From `sm` up it's back to `w-48` with `gap-3`. `variant` is ignored in this mode. The instance is `key={card.id}`'d so an open dialog can't carry over to another card when the selection changes.
  - **Archive** (`src/features/credit-cards/cards/archive-credit-card-button.tsx`): same compact `size-10` icon-button treatment (`Archive` icon), sitting right after the edit pencil. Opens `ConfirmDialog` rather than a form — archiving (`DELETE /api/v1/credit-cards/:id`, soft-delete via `archivedAt`) has nothing to fill in. On success, `router.refresh()`; the page's own `cards.find(...) ?? cards[0]` fallback (`current-bill`/`bills-summary` pages) then naturally lands on the next remaining card since the archived one drops out of `GET /api/v1/credit-cards`. Server rejects (409, shown inline) archiving a card with an unpaid balance on its current cycle.
- **Edit Transaction** (`src/features/transactions/edit-transaction-dialog.tsx`): opened from a transaction row's `Pencil` icon (see Transactions list below), not its own trigger — controlled entirely by `open`/`transaction` props, `PATCH`s to `/transactions/:id`. Fields shown depend on the row: a one-time income/expense gets payment method (expense only, hidden when `fixedCreditCardId` is set — see below) → description → amount+date side by side → category, same shape as the one-time branch of Add Expense/Income. An installment/recurring occurrence instead shows a `text-xs text-muted-foreground` notice plus only description + category — amount/date/payment method are locked once a series exists (mirrors the backend's `updateTransactionBodySchema`). Any expense but a recurring one also gets the "Share with friends" section, so an installment's notice only mentions amount and date. No "keep adding" — editing one row is a one-off.
  - **`fixedCreditCardId` prop:** set from the credit-card page's transaction list, where every row is implicitly on that one card — hides the payment-method toggle entirely (mirrors `AddCardExpenseDialog`'s own `showPaymentMethod={false}`) and always resubmits that same card id.
- **Confirm Dialog** (`src/components/confirm-dialog.tsx`): generic confirmation, for destructive actions by default — title + `text-sm text-muted-foreground` description + Cancel/`DialogDestructiveButton` footer. With `destructive={false}`, for something that loses nothing (changing the emergency fund), the button is `DialogPrimaryButton`, not red. No trigger of its own (`open`/`onOpenChange` controlled), so a Trash2 icon elsewhere can open it programmatically. `onConfirm` returns `{ok, message?}`; on failure the dialog stays open and shows the error inline instead of closing. An optional `children` slot renders between the description and the footer, for the rare case that needs one more field before confirming (`DeleteAccountCard`'s CURRENT PASSWORD input) — most callers don't pass it. `DialogDestructiveButton` (`src/components/ui/dialog.tsx`) is the same auto-width Karantina footer-button treatment as Primary/Secondary but `bg-destructive-fill text-white`. Used for deleting a transaction, archiving a credit card, and deleting the account.

## Categories

Every category is a real per-user database row — id, kind (expense/income), label, icon, and an `isFallback` flag (see below). There's no separate hardcoded "built-in" list: a fresh account is seeded at signup with the same starter set every account used to get for free, and from that point on a seeded category is edited/deleted through the exact same UI and endpoints as one the user creates by hand. All category icons share the app's `--highlight` accent color — no per-category colors. Icon bubble style: `size-9 rounded-lg bg-highlight/10` with icon `text-highlight` (in the transactions list; the in-dialog `CategorySelect` uses a smaller `size-6` bubble for the same icon+color treatment).

**Seeding at signup:** `AuthSignupForm` resolves the starter set's labels via `resolveStarterCategories()` (`src/features/categories/categories.ts`) using the client's already-locale-resolved `useTranslations()` — i.e. the labels come back pre-translated for whichever locale the signup form is rendering in. That resolved `{kind, label, icon, isFallback}[]` array is sent as part of the `POST /api/v1/users` body and inserted server-side in the same request that creates the account, so an account either has its starter categories or signup failed outright — no partial state. After that moment, the backend has no idea those labels ever came from a translation — they're just stored text, same as anything the user types into the "add category" panel. This does mean a seeded "Food" won't retranslate if the user later switches the app's language, same as a category they typed by hand.

**The fallback category:** exactly one seeded category per kind (the "Other" entry) carries `isFallback: true`. It can be renamed and re-iconed like any other, but never deleted — deleting any other category reassigns its transactions to that kind's fallback, so it has to always exist. `CategorySelect` reflects this by omitting the delete icon on that one row.

**Icon set:** a curated ~30-icon palette lives in `src/features/categories/category-icons.ts` (`CATEGORY_ICON_KEYS`, `CATEGORY_ICONS`, `DEFAULT_ICON_KEY`) — the single source of truth for turning a category's stored `icon` string into a Lucide component, used by both the transactions list and `CategorySelect`'s picker grid. Kept in sync by hand with the backend's `iconKeySchema` (`backend/src/modules/categories/schemas.ts`), which only validates the key and never renders anything. Lucide has no brand icons (no Uber/Netflix logos) — the set leans on generic category/lifestyle icons instead; consistent abstraction reads cleaner than mixed logos anyway.

The starter set itself (13 expense + 5 income entries, labels + icon key + which one is the fallback) is defined once in `src/features/categories/categories.ts` (`resolveStarterCategories`) — used only at signup, never fetched or rendered live.

## Pages

| Route | Display Name | Description |
|-------|-------------|-------------|
| `/` | DASHBOARD | What only shows across months, or by combining the other pages. Doesn't repeat them (no recent transactions) |
| `/monthly` | [CURRENT MONTH] | Month-by-month financial breakdown |
| `/friends` | FRIENDS | Friends, friend requests and shared expenses |
| `/signin` | — | Sign-in page (no sidebar) |
| `/signup` | — | Sign-up / registration page (no sidebar) |

An address no page matches is caught by `[locale]/[...rest]/page.tsx` and shows the 404 (`StatusPageCard`) in the page's language. The root `not-found.tsx` only answers when there's no locale, in English.

### Auth pages layout

Login and signup live in a `(auth)` route group inside `[locale]` — same level as `(app)`, but no sidebar and no `AppLayout`. The body's `flex h-full` flow fills the viewport directly.

Two-column split (desktop only, `hidden lg:flex` on left):
- **Left (w-1/2):** `AuthBrandCard` — `bg-card rounded-xl overflow-hidden border border-border`, fills the full column height via `flex flex-col p-7 > flex-1`. Contains the cow pattern image absolutely positioned, and the title/subtitle absolutely positioned at `bottom-7 left-7`.
- **Right (flex-1):** Vertically centered `max-w-sm` column: logo on top → intro paragraph → form fields → primary submit → OR divider → Google button → cross-link (underlined, see Components & Icons).

On mobile the left card is hidden; the right form fills the full viewport.

The `(auth)` layout's wrapper is the page's `<main>`, as in `(app)`: these pages have no header or nav, so both columns are the main content.

The page's `<h1>` ("Sign in to Crooge", `auth.<page>.heading`) is `sr-only`, at the top of the right column. The brand card's slogan can't be the heading: it's a joke, not a description of the page, and it's hidden below `lg`. The logo already tells sighted users where they are, so the heading stays invisible.

### Cow Pattern

Image file: `public/cow-pattern.webp` — decorative background overlay inside `AuthBrandCard`.

Rendered with Next.js `<Image fill sizes="50vw" />` inside the card's `relative overflow-hidden` container. Classes: `object-cover opacity-10 dark:invert` — low opacity on top of the card background in light mode; inverted so spots appear light in dark mode.

### Auth brand card titles

- **Signup:** "GET CROOOOOGY" (same in EN and PT-BR — brand language)
- **Signin:** "STAY CROOOOOGY" (same in EN and PT-BR)

Subtitles: 6 variants per page per locale, randomly picked server-side with `Math.random()` on each request (no hydration issue — picked in RSC before render). Both EN and PT-BR variants defined in `auth.signin.subtitles` / `auth.signup.subtitles` in the i18n JSON files.

### Logo on auth pages

The full logo, same asset and size as the mobile menu header: `public/crooge-logo.svg` at `width=159 height=62`, centered (`flex items-center justify-center`), `className="invert dark:invert-0"`. Works on `bg-background` in both themes. See Logo assets.

### Live password requirements (signup)

The password field has no static hint text. A live checklist of the three requirements (8+ characters, a number, a symbol) appears below the field on focus, and stays visible as long as the field has any content — it only disappears again once the field is both blurred *and* empty.

That "and empty" half matters more than it looks: hiding the list purely on blur made the list unmount the instant the user pressed the mouse down on CREATE ACCOUNT (mousedown blurs the input first), which shifted the button ~31px up the page before the click resolved. The click then landed on the container behind it and the form silently did nothing — the button was effectively unclickable straight after typing a password, and it's what made every signup E2E test hang. Keeping the list mounted while there's content keeps the layout still across the whole click, and as a bonus a user who tabs away from a rejected password can still see which rule they missed. Any future "reveal extra content near a submit button" behaviour needs the same care: never let a blur handler resize the area above a button.

While visible, the list is re-evaluated on every keystroke — no debounce, since these are cheap string checks and React already re-renders on each keystroke for a controlled input. Each row: `flex items-center gap-1.5 font-sans text-xs`, unmet = `X` icon (Lucide, `size={12}`) + `text-muted-foreground`, met = `Check` icon + `text-highlight` — reusing the same Check/highlight "confirmed" pattern as the dialogs' "keep adding" acknowledgment. The list wrapper has `aria-live="polite"` so screen readers announce progress as requirements are met.

### Dashboard page layout

Route `/`. Few words: a card has a title, a figure, and at most a line under it. What the figure means is in its `Hinted`.

- **Already spoken for** (`AlreadySpokenFor`): the headline, across the whole width, with the same border as the other pages' main card (`border-highlight/20`). The amount (`BigAmount`), what it's made of (`InfoLine`), and when the next purchase in installments ends. It's the page's largest element, so it isn't streamed.
- **Next 6 months** (`CommitmentBars`): each bar fills a track (`bg-muted`) that stands for the typical income, full `--highlight` for this month and 45% for the others. A month above the income only fills its bar, never in red: the percentage says the rest. Without a typical income there's no track, and the bars are compared with each other, like `MonthBars`. That one is for amounts per month without a limit to compare with. The amounts under the bars move to the hints when the columns are narrow.
- **The cards** (`InsightCard`): a `size-9` icon bubble and the title in Karantina, then a `Figure` (`text-3xl`). `text-highlight` is for what's good news: money made, or less spent than usual.
- **Only the cards with something to say are there**, and the rest fill the space (`insights-layout.ts`, whose test goes through every combination looking for holes). One column, two from `@xl`, three from `@4xl`. With three, the recurring expenses take two of them, with up to two small cards stacked beside them, and the other small cards share the row above.
- **It goes by its own width**, with container queries, not by the screen's: the sidebar takes up a different part of it when it's collapsed. Elsewhere, pages still use the screen's breakpoints.
- **Recurring, per year:** the 5 most expensive, and SHOW ALL for the rest. What's paid once a year has the date of the next one in a badge.
- **Nothing to add up yet** (`FirstExpense`): a line and "+ ADD EXPENSE", in place of everything.
- **Something didn't load** (`LoadError`): a line and TRY AGAIN where it would have been. When only the cards fail, the headline stays. Never the full error page, whose "Go home" leads back here.

### Monthly page layout

Four stacked sections inside a scrollable `p-4 sm:p-7 space-y-5` container:

0. **Month navigator** (`MonthNav` — client component) — `[< ChevronLeft]  MONTH YEAR  [ChevronRight >]`. Clicking prev/next updates `?month=YYYY-MM` search param via `router.push`, causing the page to re-render with the selected month's name in `PageHeader`. Validation: only `YYYY-MM` patterns matching months 01–12 are accepted; invalid values fall back to the current month.

1. **`grid grid-cols-1 sm:grid-cols-2 gap-5`** — Balance card (left) + Spending card (right), stacked on mobile, side-by-side from `sm` (640px) up.
   - Balance card: this month's net — income minus expenses, **resets every month** (not a carried-forward running total; there's no separate Account model) — large, `text-5xl text-highlight`, + income this month (secondary, `text-xl`) + "+ ADD INCOME" **Primary** button (`bg-primary`, white-on-dark). Stands apart from the Spending card with a `border-highlight/20` border on the plain `bg-card`. No gradient wash: the accent figure and border already set it apart.
   - **Money in and out of envelopes** gets its own line under income on the Balance card, SAVED and FROM SAVINGS, only in months when there was some. Underlined labels, in `text-foreground` (it's not income), and the whole line links to the savings page. It never counts as income or spent.
   - Spending card: spent this month (large, `text-5xl`) + DAILY LIMIT (remaining budget ÷ days left in the month on screen, as a `/ DAY` figure, `text-xl`; a future month has all its days left, and a month that's over shows neither the limit nor the savings line) + "+ ADD EXPENSE" **Secondary** button (`bg-muted text-foreground border border-border`, same treatment as the sidebar's active nav link). Card itself stays neutral (`bg-card`, no highlight wash) — reads as the "cost" counterpart to Balance's "asset" framing. Budget defaults to all of income (`User.savingsRate` defaults to `0`) but can be less — see the profile page's savings-rate field; when it's non-zero, a small `text-xs text-muted-foreground` line ("Saving X% of income") appears below DAILY LIMIT so the lower number doesn't look unexplained.

2. **Credit card section** — full-width bento card. Responsive layout:
   - **Mobile (below `md`):** `flex-col` — landscape card visual (`w-full aspect-[1.587]`) on top, info below.
   - **Desktop (`md`+):** `flex-row gap-7` — portrait card visual (`w-36 aspect-[0.63]`) on the left, info column on the right with `justify-between` to pin VIEW DETAILS at the bottom.
   - Info column: BILL THIS MONTH (`text-3xl`) + CLOSING DATE + DUE DATE + UPCOMING BILLS + VIEW DETAILS ghost button. Card name is not repeated (already on the card visual). The bill's amount drops to its own line, still right-aligned, when it can't fit beside the label and badge (`flex-wrap` on the row, `flex-1` on the label), so a long amount never runs past the card's padding.
   - **Follows the month navigator.** `CreditCardSection` takes the page's `month` and shows the bill **due** in that month — the one that materializes into the balance that month, so this tile and the Balance/Spending cards always describe the same money. A month with no bill due shows a zero amount and `—` for both dates. Dates come from the bill itself, never from the card's current closing/due day, so a month from before a schedule edit keeps the dates it actually had.
   - **Status badge** next to the BILL THIS MONTH label — same pill as the transaction row badge (`rounded-full px-2 py-0.5 text-xs`): PAID (`bg-highlight/10 text-highlight`), or OPEN / CLOSED / UPCOMING (`bg-muted text-muted-foreground`) for the bill's `current` / `overdue` / `future` status. `overdue` reads CLOSED, not OVERDUE: the backend means "closed and unpaid", and the app treats an unpaid bill as leaving the balance on its due date anyway.
   - UPCOMING BILLS sums unpaid bills due **after** the viewed month, not after today.
   - **Data:** one call, `GET /api/v1/credit-cards/due-bills?month=` (`getCreditCardDueBills`), which picks the bill due in the month and sums UPCOMING BILLS on the backend, for every card. The tile shows the first (oldest) card. Don't rebuild it from the card list plus card detail plus full bill history: that's what it used to do, at 13 queries per page view to show one bill and one sum.
   - CLOSING DATE / DUE DATE are "FECHAMENTO" / "VENCIMENTO" in pt-BR — two separate rows, never one label standing in for the other.

3. **Transactions list** — full-width; the server component (`transactions-list.tsx`) resolves translations/formatting and fetches one page of `GET /api/v1/transactions`, then hands the result to `MonthlyTransactionsFilter` (client component). `GET /transactions` excludes credit card purchases (same `creditCardId: null` convention as the Balance/Spending cards' summary endpoint, see "Monthly page layout" above) — a card purchase belongs to the card's own bill, not the account's month, until the bill materializes into its own non-card row; card purchases are only ever shown on the credit card's own page. Search/category/pagination are **server-side** here (`?q=`/`?category=`/`?pageSize=` search params, same idiom `MonthNav`'s `?month=` already uses) — not client-side filtering over the whole month — because a month's worth of transactions needed real pagination once search moved server-side; the credit-card page's own transaction list (`CreditCardTransactionsList` → `TransactionsFilterClient`) stays client-side filtered, since one billing cycle's transaction count has the same natural ceiling that made the account-wide list's old client-side approach safe in the first place. Both share row rendering/edit-delete dialogs via `TransactionRowList` (`src/features/transactions/transaction-row-list.tsx`) so that markup/wiring only exists once. Layout:
   - **Filter bar:** search input (Search icon + `Input`, debounced ~300ms before updating the URL) + category `Select` (applies immediately). Shows the current filter's total count in the section header.
   - **Load more:** a button below the list, shown only while fewer items are loaded than `total` — bumps `?pageSize=` by a fixed step (+20) rather than accumulating separately-fetched pages client-side. Changing the search text or category resets `pageSize` back to the default (20). Switching months via `MonthNav` drops `q`/`category`/`pageSize` entirely — a filter from one month shouldn't silently carry into the next.
   - **Transaction row:** `flex items-center gap-3`: the `size-9` icon bubble, the middle (`flex-1 min-w-0`), and a trailing group (`shrink-0`) with the amount (`text-sm font-semibold`) and the edit/delete buttons. The middle has two lines: (1) the category label (Karantina `text-xl sm:text-2xl`, truncates) followed by its badges, in a `flex flex-wrap gap-x-2 gap-y-1` row, so on a phone the badges go below the name instead of leaving it no room; (2) the description (`text-sm text-muted-foreground truncate`). The row uses `items-center` (not `items-start`) so the amount and the buttons sit vertically centred against both lines, not pinned to the top.
   - **Edit/delete:** trailing `Pencil`/`Trash2` icon buttons sit next to the amount, **always visible** (not hover-revealed — this app has to work on touch/mobile devices, which have no hover state), and open `EditTransactionDialog`/`ConfirmDialog` respectively — a single dialog pair shared across the whole list, driven by the clicked row's id rather than one dialog instance per row. Hidden entirely on a `readOnly` row (a credit card bill materialized into the account balance — see `backend/src/modules/credit-cards/materialize-bill-transaction.ts` — or the payment of a shared expense): it's a side effect, not something the user filed directly, so there's nothing to edit or delete. Unlike `CategorySelect`'s row actions (which stay hover-revealed since that's a mouse-driven dropdown context, not a primary mobile surface), transaction rows are a main page surface and need to be usable by touch.
   - **Shared expenses:** a badge of its own after the timing one, same pill and height (`bg-highlight/10 text-highlight`), with just a `Users` icon (on a phone, badges that don't fit wrap below the category name), named "Shared with Ana, Bia" for screen readers and on hover. Who owes what is on the Friends page and in the edit dialog. Deleting one with unpaid shares adds a line to the confirmation.
   - **Shared expense payments** (`readOnlyReason: "shared_expense"`): the income or expense that paying a share created. Also without edit/delete buttons, since they're undone from the Friends page. They get a highlighted SHARED badge instead of ONE-TIME, and the income's system category reads "Shared expense" (`labels.sharedExpenseRepayment`).
   - **Envelope rows** (`readOnlyReason: "envelope"`): titled SAVED or FROM SAVINGS with the envelope's name below, a highlighted MATTRESS badge, and no edit/delete buttons, since they're changed on the savings page. The amount has **no sign** and is never in the income color: the money is still the user's either way.
   - **Credit card bill rows** (`readOnlyReason: "credit_card_bill"`): the backend stores only the card's name as the description and an English "Credit Card Bill" label on the `isSystem` category, so both are translated at render time — description as `monthly.billDescription` ("{card} bill" / "Fatura {card}"), category label via `resolveCategory`'s `labels.creditCardBill` (`dialogs.common.creditCardBillCategory`). Never display a system category's stored label directly.
   - **Empty state:** "No transactions yet" (when data is empty); "No results" (when active filter returns nothing).
   - Padding: `py-1.5 sm:py-2.5` per row (tighter on mobile).

### Friends page layout

Stacked cards in the usual `space-y-5` container: pending requests (only when there are any), shared expenses, friends list. They load behind a single `<Suspense>` with one skeleton (`FriendsSkeleton`, drawn as the page of someone who shares expenses: two shared-expense cards and the friends list), not one each: the first two only exist for some users, so streaming them apart would push the friends list down the page.

**Shared expenses** (`src/features/shared-expenses/`): two cards, YOU OWE and OWED TO YOU, in a `grid grid-cols-1 lg:grid-cols-2 gap-5`, always the same height side by side. Both are left out for someone who has never shared anything. With only one side in use, the other says "Nothing to pay/receive right now", centered in whatever height it has.

- **Header:** title, and the total that is due (`text-xl font-semibold`). A per-person breakdown (`text-sm`) goes under it only with two people or more, since with one it would repeat the total.
- **Row** (`SharedExpenseRow`): the other person's avatar, then the expense's name in Karantina with the installment badge, their name and the date, and the amount with "of {total}" under it (left out when the share is the whole expense). A declined share gets a DECLINED badge after the name, outlined in red (`border-destructive text-destructive`) since it's the one state where something went wrong. Badges wrap below the name when there's no room. An optional note in `text-foreground` says what else there is to know, such as when it was paid.
- **Actions are words on their own line** (`ShareAction`, the ghost text button), not trailing icons like the friend and transaction rows. They record payments or answer another person, so they can't depend on guessing an icon, and three words don't fit beside an amount on a phone. The main one is `text-highlight`, the rest `text-muted-foreground`.
- **Order:** what needs the user comes first and is always open: declined shares (owner's side), then due ones, including "Add it to your expenses?" suggestions. UPCOMING and PAID are folded (`Disclosure`) with their count in the title. PAID starts at 20 and grows with LOAD MORE (`?paid=`).
- **Dialogs:** paying, receiving and adding an expense share `SettleShareDialog`, whose text says what will be created in *both* accounts before the user confirms. Declining, removing and undoing use `ConfirmDialog`, with a different text for installments, because those also change the later ones. If the other person changed something in the meantime, the dialog stays open, explains it and shows the new amount.
- **Badge:** the Friends menu item counts friend requests, shares waiting for the user, and invitations to shared envelopes.
- **Removing a friend** with unpaid shares adds a line to the confirmation: the shares stay open.

### Savings page layout

Route `/savings` (`/economias`), called MATTRESS / COLCHÃO, and what's in it are **envelopes** (the same word in both languages). The joke stays in those two names: every number has a plain label (SAVED, TOTAL SAVED, YIELD).

- **All envelopes:** the total card (`border-highlight/20`, `text-5xl text-highlight`) with "+ NEW ENVELOPE"; then the cards (`EnvelopeGrid`): up to three per row from `lg`, two from `sm`, and a row with fewer stretches them to fill the whole width. The whole card is a link. Archived ones are folded (`Disclosure`) at the end.
- **Last 12 months** (`SavingsChart`, a card under the total): a bar per month from zero, on `MonthBars`. All in `--highlight`, since it's a single measure: full for the current month, which is still changing, and 45% for the rest. The bars lead nowhere, so they're focusable images, and a tap shows the amount. Left out until there are two months with money.
- **One envelope** (`?envelope=`): back link, a card with the total, goal and actions, and its history. A search param like the credit card pages' `?card=`, and an unknown id falls back to the list.
- **Emergency fund:** one envelope, at most, that the dashboard counts as such. Its icon is `LifeBuoy` instead of `Mail`.
  - While there isn't one, `NewEmergencyEnvelope` takes the last place in the grid, and goes under the message when there are no envelopes. It's a dashed card without a background (`border-dashed border-muted-foreground/40`), for something that could be there, so it isn't taken for an envelope. It opens the envelope form with the name filled in, and a suggested goal when there's enough history.
  - On an envelope's page, a `LifeBuoy` icon button turns it on and off (`aria-pressed`). Only replacing another one asks first. Archived envelopes don't have it.
- **An icon button that stays on** (pressed) has the accent's tint: `border-highlight bg-highlight/15 text-highlight`, instead of `border-border bg-muted`.
- **Envelope header on a phone:** when the name doesn't fit beside the buttons, they wrap below it, on the left.
- **Two actions in one row**, the main one last, on the right, like in the dialogs: TAKE OUT (secondary), ADD MONEY (primary). It's the one card with more than one solid button, because they're the two directions of the same action. UPDATE VALUE is a bare pencil (`size-8`, no background or border) right after the amount it corrects, like the one on a transaction row.
- **Something happens on every tap:** the tapped card pulses (`LinkPending`) until its envelope arrives, since Next keeps the list on screen meanwhile. LOAD MORE dims and pulses while it waits. Each view has its own skeleton (`SavingsSkeleton`, `EnvelopeSkeleton`).
- **Two columns from `lg`:** the history sits beside the card with the user's money (YOUR PART in a shared envelope, the envelope's own card in a personal one), since neither needs the whole width. `items-start`, so a long history doesn't stretch the other card. One column below that.
- **Before and after taxes:** the big number is always before taxes. What would really be received (AVAILABLE) is one of the `InfoLine`s below, with what the envelope yields and the date the bank allows withdrawals. They only show when there's something to tell apart. The yearly rate is the envelope's own ("110% of CDI · 15.11% a year", from `yearlyYield`), not the CDI's.
- **Take out says little:** amount, date, and "Take everything out" with what's available in its label. Below it, at most two short lines, each only when it applies: what the amount means when taking everything (or how much more goes to taxes), and the date the bank allows it.
- **Breakdown** (`TotalsBreakdown`): put in, taken out, yield, taxes. The yield (when positive) and what the envelope yields (RENDE) are in `text-highlight`, like income on the month, and so are the amounts of money put in (SAVED, STARTING AMOUNT) in the history. Lines that are zero are left out.
- **Goal** (`GoalBar`): a `h-2` bar in `--highlight`, the percentage, and the goal's amount (or a `caption` instead, like the dashboard's, where the amount saved isn't above it). The percentage rounds down, so 100% means the money is there. The details view adds how much to save per month, or that the date passed.
- **Dialogs:** `MoneyDialog` covers adding, taking out, updating the value and editing an entry, since they're all an amount and a date. Adding and taking out say what happens to the month's balance. Taking out is always in what the user receives, with "About R$X more goes to taxes" as they type. "Take everything out" fills in the amount, which can then be changed to what actually arrived.
- **History:** the yield is one line per month (the month instead of a date) and each tax a line after its withdrawal. Neither has edit/delete buttons, since they're worked out from the rest.
- **Shared envelope:** two cards instead of one. The first, across the whole width, is everyone's: the total ("All of you together"), the goal and the people, each with their own total. The second, YOUR PART, has a smaller total (`text-3xl`), the details and the buttons, so it's clear that they only change the user's money. In the list, the card shows the total together with "your part" under it, and the same `Users` badge as a shared expense.
- **People** (`MembersList`): someone who hasn't answered is faded, with "Waiting for an answer". Only the manager gets an `X` per person. The dialog to share says what the others will see before anyone is invited, and so does the one to join.
- **Other people's lines in the history** start with their name in `text-foreground` and never have edit/delete buttons. JOINED and LEFT have no amount.
- **Invitations** (`EnvelopeInvitesCard`): on the Friends page, where the menu's badge counts them, and at the top of the savings page. Actions in words, like shared expenses.
- **Cancelling an invitation** asks with KEEP / CANCEL INVITATION, not CANCEL / REMOVE: next to "cancel invitation", a CANCEL button could mean either.
- **Yield settings** in the envelope form: a segmented control (follows the CDI / doesn't yield) that reveals the percentage, the date and what it's invested in, with one line of help for the tax of each. Only for accounts in BRL.
- **Deleting an envelope** warns that past balances change, and points to archiving instead.

### Bills summary chart

`BillsChart` (`src/features/credit-cards/bills/bills-chart.tsx`) on `/credit-cards/bills-summary`: one bar per bill, oldest first, inside a nested `bg-card border rounded-xl p-5` tile, 180px tall including the x-axis. The bars, tooltips and axis are `MonthBars` (`src/components/month-bars.tsx`), shared with the savings chart: use it for any other amount per month.

- **Header:** the month and the "+ ADD TRANSACTION" / ANTICIPATE button share a row and wrap when they don't fit, so a long month ("NOVEMBRO DE 2027") never touches the button or loses its year. On phones that button drops its icon and some padding to stay on the row.
- **Server-rendered markup, no charting library.** Each bar is an i18n `Link` to `?card=&month=` (`scroll={false}`, `prefetch={false}`), which is how the page picks its month. recharts used to draw it and was ~40% of the page's JavaScript, plus a measuring pass on load, for a dozen bars and a tooltip. Reach for a library again only for a chart that genuinely needs one.
- **Bars:** `rounded-t-[4px]`, 80% of their column's width, every column equally wide (`min-w-0`, or a label would widen its own), height proportional to the largest bill (a negative bill draws as empty). Colors come from `barFill`: full `--highlight` for the selected month, dimmed highlight for other unpaid bills, dimmed gray for paid ones.
- **Tooltip:** month + amount, CSS-only on hover and keyboard focus. It's supplementary: on touch a tap navigates straight to the month, and the page shows that bill below. It anchors left or right on the outer bars so it never spills out of the card.
- **X-axis labels** (`text-[11px]` short month) thin out with container queries so they never overlap on narrow screens: the latest bill is always labelled, and the rest show at every 2nd/4th/8th… bar, whatever fits `LABEL_SLOT_PX` per label.
- **Accessibility:** each link's name is "Month YEAR: amount"; the selected bar carries `aria-current`.

### Credit card visual

- Aspect ratio: `0.63` (portrait — taller than wide)
- Background: `linear-gradient(150deg, color-mix(in oklch, var(--highlight) 80%, white), var(--highlight))` — adapts to active color theme automatically
- Shine: `bg-gradient-to-b from-white/10 to-transparent` overlay
- The name is always one line, cut with "…" (`truncate`), with all of it in the `title`
- Brand: VISA → italic bold white text; Mastercard → two overlapping colored circles; others → Karantina text
- Card name: Karantina `text-2xl` top-left, white/90

## Bento Grid Notes (to evolve)

- Cards should have varied widths: some `col-span-1`, some `col-span-2`
- Each card: `bg-card border border-border rounded-xl p-5`
- Primary card label (section titles, category names): Karantina `text-2xl tracking-wide` uppercase
- Secondary card label (stat names like "INCOME THIS MONTH", "DAILY LIMIT", "CURRENT BILL"): Nunito Sans `text-sm` uppercase, `text-muted-foreground`
- Card value: Nunito Sans, large and bold
- Consider subtle `shadow-sm` on cards for depth

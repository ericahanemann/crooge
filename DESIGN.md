# DESIGN.md · Crooge

> If this file and the code disagree, the code wins until the person decides. Note the conflict under Open questions.
> This is the brief: what the product is and how it should feel. The detailed system spec (tokens, components, per-page rules) is `frontend/DESIGN.md`.

## Product
Crooge is a personal finance web app ("Get croogy. Control your finances."). It covers monthly income and expenses, categories, credit card bills, expenses shared with friends, and savings in envelopes (the MATTRESS). Mostly used **on a laptop**. The phone layout must work on touch, but it's the second screen.
Most-used screen: **Monthly**. Main job: **log transactions fast**, often several in a row (the "keep adding" flow), then see what's left to spend.

## Audience and voice
The owner and a few friends, who join for shared expenses and shared envelopes. They know each other and the app's jokes, so the UI can be casual, but every number keeps a plain label.
Voice: "Playful but minimal. Not childish, confident and fun." Jokes live in names (MATTRESS / COLCHÃO, "GET CROOOOOGY"), never in the labels of figures.
English (default) and Portuguese (Brazil). Labels are longer in pt-BR. Money is shown in the user's chosen currency and never converted. Dates and month names follow the locale.

## Mood
Words: playful, minimal, confident.
Never like: a bank's app, a generic SaaS dashboard, a crypto or trading app, a kids' piggy-bank app. Not childish.
Wanted: some of Sentry's playful energy and big, unusual type in the app itself, not only on a landing page.

## Brand
Design system source: `frontend/src/app/globals.css` (tokens: 37 colour variables with light and dark values, 4 alternative accent themes, a radius scale), `frontend/src/components/ui/` and `frontend/src/components/` (primitives and shared components), spec in `frontend/DESIGN.md`. The Penpot guide (file "crooge", page "Guide") mirrors it; `design-sync.json` records the values both sides agreed on at the last sync.
- Logo: a cow plus the "CROOGE" wordmark (`frontend/public/crooge-logo.svg`) and the cow alone (`frontend/public/cow-icon.svg`). Both are solid white, inverted to black on light backgrounds.
- Colours: pink and white. Neutral greys (shadcn neutral, oklch) with one accent, `--highlight`, which the user picks: pink (default), violet, emerald, amber or sky. Expenses are neutral, never red.
- Fonts: **Karantina** for titles, labels, nav and buttons (always uppercase, `text-2xl` minimum, `tracking-wide`). **Nunito Sans** for body text, data and helper text.
- Brand imagery: a cow-spot pattern (`frontend/public/cow-pattern.webp`) on the auth pages.

## References
- **Sentry** (sentry.io/welcome): take the playful tone and the big, unique type (mostly for a landing page, but some of it in the app). Avoid: the neon pink and acid green, the warped and rotated headline, the hard black "sticker" shadows.
- **Dark holographic finance phones** (shot shared by the person): take how it adapts to mobile, the floating bottom menu bar and the modern style: near-black surfaces, a holographic gradient only on hero pieces, one solid white action. Avoid: lavender-blue everywhere (ours follows the user's accent), thin light-weight big numbers, grey-on-black low-contrast labels.
- **SaveSmart** (shot shared by the person): take the style (a cartoon mascot, light and dark sheets with big radii) and how it adapts to mobile. Avoid: a colour per category, red or orange expense amounts, horizontal carousels, yellow as a main colour.
- **Discord** (discord.com): take the image style (glossy, toy-like 3D characters). Avoid: the blue-violet night palette, 3D characters inside app screens, busy floating backgrounds, its wide geometric font.
- **Monzo** (from `frontend/DESIGN.md`, "Monzo meets a bento box"): take the confident, fun tone. Avoid: not asked yet.

## Constraints
- Laptop first (1280 px) and phone (checked at 375 px). The sidebar shows from 1024 px; below that the layout is mobile.
- Light and dark mode, **dark by default**. Both modes and all five accents must work.
- Text contrast of at least 4.5 (WCAG AA), also for accent-coloured text in light mode (`--highlight-text`). Every control has an accessible name.
- Touch: no primary action depends on hover.
- Icons: Lucide only. No emoji, no brand logos.
- Motion: small and purposeful (pulses while loading, short height animations), switched off with reduced motion.

## Decisions log
- 2026-12-30 — Brief written from an interview plus the existing code and `frontend/DESIGN.md` — to give craft one place to read the product, mood and references before each design task.
- 2026-12-30 — Laptop first, phone second — it's where the app is mostly opened. Monthly's fast logging is the main job.
- 2026-12-30 — Any holographic or gradient effect follows the user's accent, never a fixed palette — accents are user-selectable, and the person ruled out fixed lavender-blue and blue-violet palettes from the references.
- 2026-12-30 — Design system imported into Penpot: 108 tokens in 8 sets under the code's own names, themes Mode (Light, Dark) × Accent (Pink, Violet, Emerald, Amber, Sky), and 14 components drawn with their states (card CTA, dialog, ghost and icon buttons, row action, text and money fields, category select and menu, checkbox, segmented control, option card, transaction row, stat card). Everything else is listed in the guide's component index as "in code only" — so screens get designed with the pieces the code already has.
- 2026-12-30 — Colours in Penpot are sRGB hex converted from the code's oklch — Penpot can't store oklch. Six fall outside sRGB and are clipped: `--destructive` (both modes), `--destructive-fill`, and the violet, emerald and amber `--highlight`. The code's oklch stays the source; `design-sync.json` keeps both values.
- 2026-12-30 — Tailwind's `--shadow-*` and `--tracking-wide` aren't Penpot tokens — Penpot refuses negative shadow spread and stores letter spacing in px. They're drawn on the shapes instead.
- 2026-12-30 — The default pink in `frontend/DESIGN.md` was corrected to the code's value, `oklch(77.034% 0.14569 1.964)` — the code was right, the doc was stale.
- 2026-12-30 — States the code doesn't style are drawn and labelled "proposed": focus on Secondary and Destructive dialog buttons, the ghost text button, the icon button and the option cards — so the guide never claims the code does more than it does.
- 2026-12-30 — Every control shows keyboard focus with the Primary's ring (3px, `--highlight` at 50%), drawn once in `globals.css` as the focus outline. Menu items show focus as a highlighted row. Fields keep shadcn's grey ring — the grey browser outline was barely visible on `--muted`, white and red buttons, and the header's menus showed no focus at all. The guide's "proposed" focus states are now what the code does.
- 2026-12-30 — The Balance card has the accent border only, no gradient wash — the accent figure and border already set it apart. `frontend/DESIGN.md` was corrected.
- 2026-12-30 — The transaction row keeps the code's layout: badges after the category name (wrapping below it on a phone), the amount at the trailing edge with edit and delete — the amount lines up with the row's actions, and the badges read as tags of the category. `frontend/DESIGN.md` was corrected.
- 2026-12-30 — In the installments form, date and category stack on a phone — side by side, the category's + button left the dialog and its name was cut to three letters. Dropped: only letting the select shrink ("SHO…"), and moving category to its own row at every width (the desktop dialog has room for both).
- 2026-12-30 — Both credit card pages show the same empty state, with the button to add a card — the statements summary was a dead end. Dropped: sending people to the current statement page to add it there.
- 2026-12-30 — "Anticipate payment" says so when there's nothing to anticipate, instead of an empty form with a disabled button. Dropped: disabling the button that opens it, which would leave people guessing why.
- 2026-12-30 — A preference that can't be saved says so under its field, and the theme and accent go back to the saved ones — the page showed a choice the server never got. Dropped: a toast (the app has none) and retrying by itself (a second failure would still be silent).
- 2026-12-30 — In Monthly's credit card section, the bill's amount moves to its own line when it doesn't fit next to the label — a five-figure bill in Portuguese ran past the card's padding on a phone. Dropped: a smaller amount on phones (it's the card's main number) and cutting it (money is never cut).
- 2026-12-30 — A card's main amount shrinks when it can't fit its card — from a million in savings on a phone, and from five figures in Monthly's two columns, it ran past the card's edge. Dropped: a smaller size on every phone (most amounts fit) and short forms like "R$1.4M" (the exact number is the point of the card).
- 2026-12-30 — An address that doesn't exist shows the 404 in the page's language — the translated page was there, but nothing led to it, so everyone got the English one.
- 2026-12-31 — A credit card's name is always one line, cut with "…" — on two or three lines it made the card look broken.
- 2026-12-31 — In every dialog, Cancel goes on the left and the main action on the right, and "Keep adding" moves to its own line above them.
- 2026-12-31 — The envelope page and "Take out" say less: no "Estimated, before taxes", "Available" instead of "Available to take out", and the envelope's own yearly rate instead of the CDI's. Dropped: keeping the CDI's rate with fewer words, which would read as the envelope's.
- 2026-12-31 — The Friends page shows one total for each side, without the list of what each friend owes — it repeated the shares right below it.
- 2026-12-31 — A past month has no daily limit, and a future one divides by all its days — it used to divide every month by the days left in today's.
- 2026-12-31 — A field with an error gets a red border and is announced as invalid, besides the message under it. Dropped: only announcing it.
- 2026-12-31 — The language changes only after it's saved; if that fails, the page stays as it was and says so. Dropped: switching at once and showing the error in the new language.
- 2026-12-31 — "Cancel invitation" asks with KEEP / CANCEL INVITATION, and the card payment dialog is titled PAY STATEMENT instead of AMOUNT.
- 2026-12-31 — The sidebar's credit cards group opens on its own pages. Dropped: always closed, which hid the current page.
- 2026-12-31 — Loading placeholders have the size of what replaces them, Friends included.
- 2027-01-01 — The dashboard shows six things: what's already spoken for in the next months, the emergency envelope, categories off their usual, the yearly cost of recurring expenses, the best card today and small purchases. They only show across months or by combining pages. Dropped: recent transactions (Monthly has them), no-spend streaks (a day not logged looks like a day without spending), favourite places (descriptions are free text), how long friends take to pay back (awkward between friends) and an end-of-month forecast (future income isn't in the app).
- 2027-01-01 — The dashboard only says how long savings would last for an envelope marked as the emergency one. Dropped: counting every envelope (a trip fund isn't for emergencies) and excluding envelopes one by one.
- 2027-01-01 — The dashboard counts only the user's part of shared expenses, so paying for everyone doesn't look like overspending. Its totals won't match Monthly's, and it says so.
- 2027-01-01 — The dashboard puts "Already spoken for" first, as a wide card with a bar per month inside a track that stands for the typical income, and everything else in smaller cards. What the envelopes yielded gets its own card. Dropped: three columns by time (today, this month, ahead) and big sentences instead of cards.
- 2027-01-01 — Dashboard cards show a title, a figure and as few words as possible. Explanations go in a tooltip on hover, keyboard focus and tap, in the month bars' style. Dropped: a sentence under each figure, which was too much text.
- 2027-01-01 — Dashboard cards with nothing to say disappear and the rest regroup, so there are no placeholders for a missing emergency envelope or for the first week of the month. Up to two small cards sit beside the recurring expenses and the others go in the row above.
- 2027-01-01 — Without enough history for a typical income, the dashboard's bars are compared with each other, without the track. A month above the typical income fills its bar, and the amount and percentage say by how much. Never red.
- 2027-01-01 — The dashboard lists the 5 most expensive recurring expenses, with "Show all" for the rest.
- 2027-01-01 — When the dashboard can't load, it says so inside the page, with the menu still there. Dropped: the full error page, whose "Go home" leads back to the dashboard.
- 2027-01-01 — While there's no emergency fund, a dashed card at the end of the envelopes offers to create one, and the form suggests a goal. Dropped: a checkbox in the envelope form, which is already long and which nobody would find.
- 2027-01-01 — An existing envelope becomes the emergency fund with a life buoy button next to its other actions, in the accent colour when it's on. Only replacing another one asks for confirmation, with a white button since nothing is lost. On a phone, when the name doesn't fit beside the buttons, they move below it.
- 2027-01-01 — The emergency fund's icon is a life buoy, on its envelope and on the dashboard. Dropped: an umbrella ("rainy day" doesn't exist in Portuguese, and it's one of the category icons), a shield (every bank's), a siren (an alarm) and a piggy bank (already means saved money).

## Open questions
- **How far does a "metallic cartoon / holographic, glassy" look go?** The idea is to generate holographic, metallic cartoon images for a landing page and have the app match them. Still undecided ("idk"): only images and hero pieces (balance, credit card visual), or glassy surfaces across the app? To explore with options on the first screen that uses it.
- **Landing page:** there's no signed-out landing page in the code yet (`/` is the dashboard). Is one planned, and does it get the Sentry-style treatment? (assumed from the Sentry reference)
- **Mobile navigation:** the code uses a burger button and a full-screen menu. The references ask for a floating bottom bar. Replace it? Code wins until decided.
- **A mascot:** SaveSmart and Discord both lean on characters. Should the cow become an illustrated or 3D character (landing and big moments only, per the Discord avoid), or stay a logo?
- **Monzo:** still a reference? What should be avoided from it?

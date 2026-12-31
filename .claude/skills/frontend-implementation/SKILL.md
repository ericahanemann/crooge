---
name: frontend-implementation
description: How to build a UI change in Crooge's frontend so it is fast, accessible and idiomatic, and when it counts as done. Use whenever you implement or change anything in `frontend/`: a screen designed with craft/Penpot, a new page, section, component or dialog, data loading, or a performance fix, even when the user just says "implement this" or "build the design". Also use before telling the user a frontend change is finished. Covers which Vercel React rules to read for the code you touch, where this repo overrides them, and the Lighthouse budget gate that runs in CI.
---

# Implementing a frontend change

A design is implemented when it looks like the design, follows the repo's patterns, and keeps the pages fast: every page in `frontend/lighthouse/budgets.cjs` meets its budgets on a mobile and a desktop run. Code quality and speed aren't a trade: the patterns below are what make the pages fast. A score earned by a hack doesn't count.

Design work itself (what the screen looks like, its states, the options) goes through craft first (`using-craft` routes it). This skill starts once there's a design to build.

## 1. Before you write code

1. Read `frontend/AGENTS.md` and `frontend/DESIGN.md`. For a new screen, also read the brief, `DESIGN.md` at the repo root.
2. Map the design onto what exists. `frontend/DESIGN.md` names the shared pieces (dialogs, money input, category picker, segmented control, transaction rows, `MonthBars`, `Disclosure`…). A new reusable piece is a system change: record it in `frontend/DESIGN.md`.
3. Read the Vercel rules for what you're about to touch. The index is `.claude/skills/vercel-react-best-practices/SKILL.md`, and each rule is a file in its `rules/` folder. Read the files, not only the one-line index:

| You're touching | Read these rules |
|---|---|
| A page, or a section that loads data | `async-parallel`, `async-suspense-boundaries`, `async-defer-await`, `server-parallel-fetching`, `server-cache-react`, `server-serialization`, `server-dedup-props` |
| A client component (`"use client"`) | `bundle-barrel-imports`, `bundle-dynamic-imports`, `bundle-conditional`, `bundle-preload`, `server-serialization`, `rerender-no-inline-components` |
| A form, a filter or other client state | `rerender-derived-state-no-effect`, `rerender-move-effect-to-event`, `rerender-transitions`, `rendering-usetransition-loading`, `rerender-use-deferred-value`, `rendering-conditional-render` |
| A long list | `rendering-content-visibility`, `js-index-maps`, `js-set-map-lookups` |
| Images, fonts, the page's largest element | `server-hoist-static-io`, `rendering-resource-hints`, and the `next/image` doc in `node_modules/next/dist/docs/` |
| A third-party script (Google sign-in, anything external) | `bundle-defer-third-party`, `rendering-script-defer-async` |
| A Server Action | `server-auth-actions`, `server-after-nonblocking` |
| Anything on the server | `server-no-shared-module-state` |

### Where this repo overrides Vercel

The repo's own guides win when they disagree:

- **No client-side fetching.** Reads are async Server Components calling the feature's `queries.ts`; writes are Server Actions followed by `router.refresh()`. The browser never calls the backend, so `client-swr-dedup` doesn't apply.
- **The React Compiler memoizes.** Write plain components and plain values. Don't add `useMemo`, `useCallback` or `memo` by reflex (`rerender-memo`, `rerender-simple-expression-in-memo`, `advanced-use-latest`, `advanced-event-handler-refs`), only for a cost you've measured that remains with the compiler on.
- **Never cache user data across requests** (`server-cache-lru`). Every response belongs to one user; a module-level cache can serve it to another. `cache()` per request is fine.
- **Dialogs load with `useLazyDialog`** (`src/components/use-lazy-dialog.ts`), this repo's form of `bundle-dynamic-imports` + `bundle-preload`.

## 2. While you build

These are the patterns that decide the budgets. Each line names the metric it protects.

- **Server Components by default** (TBT, JS size). `"use client"` goes on the smallest interactive part, which gets pre-rendered `ReactNode`s from the server, never functions.
- **Stream, don't wait** (LCP). The page renders its header from cheap inputs; each data section fetches inside its own `<Suspense>`, except the one with the largest element (next point). `app/[locale]/(app)/monthly/page.tsx` is the reference. Independent fetches start together; data that several sections need goes through `cache()`.
- **The largest element arrives in the first HTML** (LCP). Usually it's the page's headline number, a card or the title. It renders outside every `<Suspense>`, a route's `loading.tsx` included: React shows a boundary that resolves after the first paint no sooner than 300 ms later, and Lighthouse then counts every script that loaded meanwhile. It must not wait on client state, an effect or hydration, and it gets no fade-in. If it's an image: `next/image` with `loading="eager"` and `fetchPriority="high"`, or `preload` (`priority` is deprecated in this Next.js).
- **Nothing moves after it paints** (CLS). A skeleton has the size of what replaces it. Images have dimensions (or `fill` with `sizes`). Fonts come from `next/font`. Nothing is inserted above content that's already on screen.
- **Little work on the main thread** (TBT, which stands in for INP in the lab). No heavy computation during render or hydration. Non-urgent updates go in a transition. Third-party code loads after hydration. A new dependency needs a reason: check what the platform and the repo already offer first.
- **Accessible by construction** (the accessibility score must be 100). Every control has a name, a combobox included (see `frontend/DESIGN.md`, Components & Icons). Each page has one `<main>`. Links in running text look like links without relying on colour. Headings are in order, and text meets contrast in both themes and every accent.

**Never trade code quality for a score.** Don't hide content from Lighthouse, sniff its user agent, drop a feature, turn an audit off, put `aria-hidden` on real content, or lower a budget. The budgets in `frontend/lighthouse/budgets.cjs` are the user's decision: if one looks wrong for a page, say so and let them decide.

## 3. When it counts as done

1. The package checks from `frontend/AGENTS.md` pass (lint, typecheck, tests), and the behaviour has a test (`.claude/skills/nextjs-frontend-testing/SKILL.md`).
2. Review your own diff against the rules you read in step 1. Name the ones that applied and how the change meets them.
3. `frontend/DESIGN.md` describes any convention you added or changed.
4. **Penpot shows the change.** If it changes how a page looks or which states it has, update that page's boards (every width and state it touches, built from the Guide's components) and its `screens` entry in `design-sync.json`. A changed token or component goes through `craft-sync` first, so the boards pick it up from the Guide. If Penpot can't be reached, report the sync as pending and name the boards that are out of date.
5. **The Lighthouse gate.** It runs in CI (`.github/workflows/lighthouse.yml`), started by hand on the pull request's branch before a change to `frontend/`, `backend/src/` or `backend/prisma/` merges. Until a run of this change is green, report the work as **"implemented, Lighthouse pending"**, never as done.

### Reading the Lighthouse run

You don't push or start workflows: the user pushes, then runs it from Actions → Lighthouse → Run workflow, on the branch. Then, with the branch name:

```bash
gh run list --workflow=lighthouse.yml --branch <branch> --limit 1   # the run id and status
gh run watch <id> --exit-status                                     # wait for it
gh run view <id> --log-failed                                       # what failed
gh run download <id> -n lighthouse-reports -D <scratch dir>         # the full reports
```

- Without `gh` on the machine, ask the user for the job summary, or for the `lighthouse-reports` artifact unzipped into a folder you can read.
- The job summary (and the end of the log) has a table: one row per page and form factor, the median of three runs, misses in bold.
- For a miss, open the page's JSON report from the artifact. A category score lists its failing audits (`score` below 1). For a metric, look at `lcp-breakdown-insight` (which element, and where its time went) and `lcp-discovery-insight` (LCP), `cls-culprits-insight` and `layout-shifts` (CLS), and `long-tasks`, `bootup-time` and `unused-javascript` (TBT).
- Fix the cause, tell the user what to push, and read the next run.
- A miss on a page this change didn't touch, or that was already there before it, isn't silently fixed in the same change. Report it and ask, so the fix gets its own commit.
- When it's green, report the medians of the final run for the pages you changed.

### Running it locally

`npm run lighthouse` (in `frontend/`) needs a production build (`npm run build && npm run start`) and the test backend (`npm run test:e2e:server` in `backend/`). On `next dev` the numbers mean nothing. A full build plus Chrome is heavy, so **don't start one without asking the user**; CI is where the gate runs. For a quick local look, `CROOGE_LH_RUNS=1` audits each page once. On WSL, also set `CHROME_PATH=/usr/bin/google-chrome-stable`.

## Common mistakes

| Thought | Reality |
|---|---|
| "Lint, types and tests pass, so it's done" | It's "implemented, Lighthouse pending" until the CI run is green. |
| "I'll fetch it in a `useEffect` so the section can be a client component" | The data goes in a Server Component; only the interactive bit is client. |
| "I'll wrap it in `useMemo` to be safe" | The compiler does that. Manual memo is for a measured cost. |
| "This skeleton is roughly the size" | Roughly means a layout shift. Match the final size. |
| "Performance is 88 on this page; I'll set its budget to 85" | Budgets are the user's call. Find the cause, or ask. |
| "The run failed on a page I didn't touch, I'll fix it in passing" | Report it and ask; unrelated fixes get their own change. |
| "I'll import the dialog normally, it's small" | One static import pulls it into the page bundle. Use `useLazyDialog`. |

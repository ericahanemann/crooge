# Crooge — agent guide

Crooge is a personal finance web app: monthly income and expenses, categories, credit cards (billing cycles, current and future bills, paying bills early), expenses shared with friends, and savings kept in envelopes. Every user has one implicit balance. There is no "bank account" entity.

This file covers the whole repo. Before you work inside a package, also read that package's guide:

- `backend/AGENTS.md`: Fastify + Prisma + PostgreSQL API
- `frontend/AGENTS.md`: Next.js App Router web app

## Repository layout

```
backend/    Fastify 5 + Prisma 7 + Zod 4 API (Node 24, ESM, TypeScript run natively by Node)
frontend/   Next.js (App Router, React 19, Tailwind 4, next-intl, shadcn/Base UI)
docs/       Product docs: requirements and business rules, TODO/roadmap
scripts/    Root helper scripts (e.g. waiting for Postgres before `npm run dev`)
.claude/skills/   Agent skills: testing playbooks (backend and frontend), how to implement a frontend change (`frontend-implementation`), and links to the skills below. Plain Markdown, so any agent can read them.
.agents/skills/   Third-party skills installed with the `skills` CLI: React/Next.js performance rules and the craft design skills. Pinned in `skills-lock.json` and linked into `.claude/skills/`. Update them with the CLI, not by hand.
.husky/     Git hooks (husky). `pre-commit` runs lint-staged with the per-package `.lintstagedrc.json`
.github/workflows/  CI on every PR and push to main: Biome + typecheck, and tests. Lighthouse budgets and E2E run by hand (workflow_dispatch)
DESIGN.md         The design brief: product, audience, mood, references, design decisions and open questions (the system spec is `frontend/DESIGN.md`)
design-sync.json  What Penpot and the code last agreed on: token values, which components are drawn, and each page's boards (route, widths, states)
```

`backend/` and `frontend/` are independent npm packages, each with its own `package.json`, lockfile, `node_modules`, `.nvmrc` and `biome.json` (both extend the root `biome.json`). Run package commands from inside the package folder. The root `package.json` only orchestrates local dev and installs the git hooks (husky + lint-staged).

## Sources of truth (read these instead of guessing)

| Question | Where to look |
|---|---|
| What the product does, business rules, non-functional requirements | `docs/functional-requirements-business-rules-and-non-functional-requirements.md` |
| What's planned next | `docs/TODO.md` |
| Data model | `backend/prisma/schema.prisma` (comments explain the reasoning behind fields) |
| Full list of API endpoints | the route registrations in `backend/src/app.ts`; live OpenAPI at `http://localhost:3333/docs` |
| How the UI should look and behave | `frontend/DESIGN.md` |
| How the product should feel, design references, open design questions | `DESIGN.md` (the brief) |
| The design tool's copy of the system | Penpot file "crooge": the page "Guide" has the tokens (under the code's CSS names) and the drawn components, and each app page has a Penpot page with its states. It mirrors the code; `design-sync.json` records the last sync |
| How to write tests | `.claude/skills/fastify-prisma-testing/SKILL.md`, `.claude/skills/nextjs-frontend-testing/SKILL.md` |
| React/Next.js performance patterns | `.claude/skills/vercel-react-best-practices/SKILL.md` |
| How to implement a UI change, and when it counts as done | `.claude/skills/frontend-implementation/SKILL.md` |
| Performance and accessibility budgets per page | `frontend/lighthouse/budgets.cjs` (checked by `.github/workflows/lighthouse.yml`) |
| Setup from a fresh clone | `README.md` |

When these sources disagree with your assumptions, the sources win. When they disagree with the code, the code is what runs: fix the doc or ask.

## Running locally

```bash
npm run dev            # from the repo root: starts Postgres (docker compose), then backend :3333 + frontend :3000
```

This needs `backend/.env` and `frontend/.env.local`. Both are gitignored, and `README.md` explains how to create them. Each package can also run alone with `npm run dev` inside its folder.

## Browser automation MCP (Playwright)

This dev environment has a `playwright` MCP server configured at the user scope (`~/.claude.json`). It runs Chrome headlessly for browser automation — useful for E2E spot-checks, inspecting the live UI, or debugging visual issues without leaving the agent session.

**Check before using:** confirm the MCP is active by looking for `playwright` in the available tools. If it is missing, set it up with:

```bash
# 1. Install Chrome (if not already present — verify with: google-chrome-stable --version)
curl -fsSL https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb -o /tmp/chrome.deb
sudo apt-get update -qq && sudo apt-get install -y libxfixes3 libxkbcommon0 libxrandr2 xdg-utils
sudo apt-get install -y /tmp/chrome.deb

# 2. Register the MCP server at user scope
CLAUDE=$(find /home/codespace/.vscode-remote/extensions -name "claude" -type f 2>/dev/null | head -1)
$CLAUDE mcp add --scope user playwright -- npx @playwright/mcp@latest \
  --browser chrome \
  --executable-path /usr/bin/google-chrome-stable \
  --headless \
  --no-sandbox
```

Restart Claude Code after step 2 for the server to appear.

## Cross-cutting rules

These hold across both packages. Breaking one of them is a bug even when the tests pass.

- **Per-user isolation.** Every backend query on user data is scoped by the authenticated `userId`. A user can never read or change another user's rows. For a resource that isn't theirs, return 404, never 403. There are two exceptions, each with all of its writes in one file. Don't add others elsewhere:
  - Paying a shared expense or undoing that payment also creates or deletes the matching transaction in the other person's account (`backend/src/modules/shared-expenses/payments.ts`).
  - Renaming a shared envelope, removing someone from it, and being the last one left change the name, goal and membership of other members' envelopes, never their money (`backend/src/modules/envelopes/sharing.ts`). Members can also read a little of each other's part, limited to what `shared-view.ts` returns.
- **Money.** The database stores amounts as Prisma `Decimal`, never floats. The API sends a transaction as one signed `amount` (income positive, expense negative), with no separate type field. Currency is display-only: changing it never converts stored values.
- **Months** are passed as `"YYYY-MM"` strings throughout the API and in the UI's URL params.
- **API contract.** All business routes live under `/api/v1`. The frontend is the only consumer and ships from the same commit as the backend. The frontend keeps hand-written mirrors of the backend's contract, so a change to a response shape, error code or input bound must update both sides in the same change:
  - response types: `frontend/src/lib/types.ts` (and other types in `frontend/src/lib/`)
  - input bounds: `frontend/src/lib/limits.ts` mirrors `backend/src/http/schemas/common.ts`
  - error body: `frontend/src/lib/api-error.ts` (`ApiError`: `status`, `message`, `issues`); each feature's `actions.ts` maps status codes and `code`s to UI cases
- **Error shape.** Errors are `{ message }`. Validation errors are `400 { message, issues }`. When one status code can mean several things (e.g. 422), the response carries an explicit `code` so the frontend can tell the cases apart.
- **Users see two languages.** Every user-facing string exists in English and Brazilian Portuguese (see `frontend/AGENTS.md`). Code, comments, commits and docs are in English.

## Design and UI work

UI work runs through skills in `.claude/skills/`, which any agent can read. Claude Code loads them by name. Pick by the situation:

| The situation | Skill |
|---|---|
| Design, create, mock up or redesign a page, screen, flow or element | `craft` |
| Set up the design, or define the style, brand or guidelines | `craft-setup` (the brief, `DESIGN.md`, already exists: use `craft` for screens) |
| Options, alternatives, other directions, "I don't like it", "rethink this" | `craft-explore` |
| Review, refine, polish, "feels off", or you're about to show your own design | `craft-critique` |
| Tokens, the style guide, a new or changed component, "make consistent", "audit" | `craft-system` |
| Bring the design system into Penpot, or apply the guide's changes to the code | `craft-sync` |
| "What states are missing?", "is this ready for dev?" | `craft-states` |
| Build a design in code, or any change under `frontend/` | `frontend-implementation` |

`using-craft` explains how the craft skills fit together. Follow each skill's stops for the user's approval: ask and wait, never decide for them. A change the user described exactly (one value, one label, one colour) needs no skill: make it where it's defined and say what it affects.

**Penpot follows the code in the same piece of work.** A change under `frontend/` that changes how a page looks, or which states it has, also updates that page's boards in Penpot (every width and state it touches) and its entry under `screens` in `design-sync.json`. Token and component changes go through `craft-sync`. If Penpot can't be reached, say in your report that the sync is pending and name the boards; never skip it silently.

A frontend change is done only when the Lighthouse workflow passes for it. The user starts it by hand on the pull request's branch (Actions → Lighthouse → Run workflow) before merging, so until a run passes report the work as "implemented, Lighthouse pending". `frontend-implementation` says how to read the run.

## How to work in this repo

- **Never create branches, commit, push or open PRs.** Edit files only. When the work is done, give the user a short git guide to run themselves. Read-only git (`status`, `diff`, `log`) is fine.
- **The git guide** (whenever the user asks for it or you offer one):
  - **Branch:** by default, create a new feature branch from an up-to-date `main` (`git switch main && git pull && git switch -c <branch>`). If the work continues something already in progress on the current feature branch (e.g. a larger fix spanning several sessions), commit on that branch instead and say why. Never commit straight to `main`.
  - **Branch names** look like `feat/<topic>` or `fix/<topic>` (e.g. `fix/backend-hardening`). No date suffix.
  - **Staging:** `git add` only the files this change touched, never `git add .`/`-A`, so unrelated uncommitted work stays out.
  - **Commit messages are a single line** in Conventional Commits format with a scope: `feat(backend): …`, `fix(frontend): …`, `test(backend): …`, `docs: …`. No body, and no trailers: no `Co-Authored-By`, no "Generated with" lines. Split unrelated changes into separate commits, one line each.
- **Don't run destructive commands on the dev database.** Never run `docker compose down -v`, drop or reset the database, or run `prisma migrate reset` against the local Postgres (`backend/docker-compose.yml`) unless the user asks for it. The user keeps real local data there. Automated tests never need it: they start their own disposable Postgres through Testcontainers.
- **Verify before you say it's done.** Run the checks for every package you touched (listed in each package's guide): Biome lint and format, typecheck, and tests. CI runs `npm run lint:ci` (`biome ci`), `npm run typecheck` and `npm test` in each package. The pre-commit hook only covers Biome on staged files, so it doesn't replace these checks. A frontend change also needs a passing Lighthouse run (see Design and UI work).
- **Add tests with behavior changes.** Every bug fix or feature gets a test that fails without it. Follow the testing skills linked above.
- **Comments explain *why*.** The codebase uses comments for decisions, trade-offs and non-obvious constraints, not to restate code. Keep that style, and update a comment when its reasoning changes.
- **Match the existing patterns.** Before you add something new, find the closest existing example (a route, a dialog, a server action) and follow its shape.
- **Keep docs current.** If you change a business rule, update the requirements doc. If you change UI conventions, update `frontend/DESIGN.md`. If you change a convention described in an `AGENTS.md`, update that file. Only put durable guidance in these files: no file counts, feature status lists or anything else that goes stale quickly.

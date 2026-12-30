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
.claude/skills/   Agent skills: testing playbooks (backend and frontend) and React/Next.js performance rules. Plain Markdown, so any agent can read them.
.agents/skills/   Third-party skills installed with the `skills` CLI, pinned in `skills-lock.json` and linked into `.claude/skills/`. Update them with the CLI, not by hand.
.husky/     Git hooks (husky). `pre-commit` runs lint-staged with the per-package `.lintstagedrc.json`
.github/workflows/  CI on every PR and push to main: Biome + typecheck, and tests. E2E is manual (workflow_dispatch)
DESIGN.md         The design brief: product, audience, mood, references, design decisions and open questions (the system spec is `frontend/DESIGN.md`)
design-sync.json  What the Penpot guide and the code last agreed on: token values and which components are drawn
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
| The design tool's copy of the system | Penpot file "crooge", page "Guide": tokens under the code's CSS names and the drawn components. It mirrors the code; `design-sync.json` records the last sync |
| How to write tests | `.claude/skills/fastify-prisma-testing/SKILL.md`, `.claude/skills/nextjs-frontend-testing/SKILL.md` |
| React/Next.js performance patterns | `.claude/skills/vercel-react-best-practices/SKILL.md` |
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

## How to work in this repo

- **Never create branches, commit, push or open PRs.** Edit files only. When the work is done, give the user a short git guide to run themselves. Read-only git (`status`, `diff`, `log`) is fine.
- **The git guide** (whenever the user asks for it or you offer one):
  - **Branch:** by default, create a new feature branch from an up-to-date `main` (`git switch main && git pull && git switch -c <branch>`). If the work continues something already in progress on the current feature branch (e.g. a larger fix spanning several sessions), commit on that branch instead and say why. Never commit straight to `main`.
  - **Branch names** look like `feat/<topic>` or `fix/<topic>` (e.g. `fix/backend-hardening`). No date suffix.
  - **Staging:** `git add` only the files this change touched, never `git add .`/`-A`, so unrelated uncommitted work stays out.
  - **Commit messages are a single line** in Conventional Commits format with a scope: `feat(backend): …`, `fix(frontend): …`, `test(backend): …`, `docs: …`. No body, and no trailers: no `Co-Authored-By`, no "Generated with" lines. Split unrelated changes into separate commits, one line each.
- **Don't run destructive commands on the dev database.** Never run `docker compose down -v`, drop or reset the database, or run `prisma migrate reset` against the local Postgres (`backend/docker-compose.yml`) unless the user asks for it. The user keeps real local data there. Automated tests never need it: they start their own disposable Postgres through Testcontainers.
- **Verify before you say it's done.** Run the checks for every package you touched (listed in each package's guide): Biome lint and format, typecheck, and tests. CI runs `npm run lint:ci` (`biome ci`), `npm run typecheck` and `npm test` in each package. The pre-commit hook only covers Biome on staged files, so it doesn't replace these checks.
- **Add tests with behavior changes.** Every bug fix or feature gets a test that fails without it. Follow the testing skills linked above.
- **Comments explain *why*.** The codebase uses comments for decisions, trade-offs and non-obvious constraints, not to restate code. Keep that style, and update a comment when its reasoning changes.
- **Match the existing patterns.** Before you add something new, find the closest existing example (a route, a dialog, a server action) and follow its shape.
- **Keep docs current.** If you change a business rule, update the requirements doc. If you change UI conventions, update `frontend/DESIGN.md`. If you change a convention described in an `AGENTS.md`, update that file. Only put durable guidance in these files: no file counts, feature status lists or anything else that goes stale quickly.

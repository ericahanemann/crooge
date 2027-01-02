# Backend — agent guide

Read the repo-wide guide first: `../AGENTS.md`. `README.md` in this folder explains the reasoning behind the structure in more depth.

## Stack

- **Node 24, ESM, no build step.** Node runs TypeScript directly (type stripping), so:
  - Relative imports **must include the `.ts` extension** (`import { prisma } from "../../lib/prisma.ts"`).
  - Use only erasable TypeScript syntax: no `enum`, `namespace` or constructor parameter properties. Use union types or `as const` objects instead.
  - `tsc` only typechecks (`noEmit`).
- **Fastify 5** with `fastify-type-provider-zod`. Zod schemas validate requests, serialize responses *and* generate the OpenAPI docs.
- **Prisma 7** (`prisma-client` generator + `@prisma/adapter-pg`). The generated client lives in `src/generated/prisma`. Import it from `src/generated/prisma/client.ts`, never from `@prisma/client`. It is regenerated on `npm install` (postinstall) or with `npx prisma generate`.
- **Zod 4**, **@fastify/jwt** (short-lived access tokens) with DB-backed rotating refresh tokens, **argon2** password hashing, **Sentry** for unexpected errors (production only).
- **Biome** for lint and format, **Vitest** + **Testcontainers** for tests.

## Commands (run inside `backend/`)

```bash
npm run dev          # watch mode, reads .env (needs local Postgres: `docker compose up -d`)
npm run typecheck    # tsc --noEmit
npm run lint         # biome check (lint + format + import order)
npm run format       # biome format --write
npm test             # vitest run: starts a throwaway Postgres container (needs Docker running)
npx vitest run tests/integration/routes/<file>.test.ts   # a single test file
```

Before you call a change done: `npm run typecheck && npm run lint && npm test`.

## Layout

```
src/
  app.ts               # composition root: plugins, error handler, and the explicit list of every route
  server.ts            # entrypoint (listen + graceful shutdown)
  env/                 # zod-validated env vars; boot fails fast if any are invalid
  lib/                 # truly shared infra (prisma client, sentry, trust-proxy)
  http/
    api-prefix.ts      # "/api/v1"
    hooks/authenticate.ts
    schemas/common.ts  # cross-module zod shapes: error response, "YYYY-MM" month, uuid params, input bounds
    rate-limit.ts
  modules/<resource>/
    routes/<verb-noun>.ts   # one endpoint per file
    schemas.ts              # zod response shapes reused across the module's routes
    serialize*.ts           # DB row -> API DTO mappers
    *.ts                    # domain logic (e.g. billing cycles, recurring occurrences)
prisma/
  schema.prisma
  migrations/
tests/
  integration/         # real HTTP via app.inject() against real Postgres (most tests go here)
  unit/                # pure domain logic with lots of branches (dates, billing cycles…)
  setup/               # global setup (Testcontainers), test-db reset, factories
  e2e-server.ts        # backend used by the frontend's Playwright suite
```

Modules own their resource but may import from each other when the domain requires it (e.g. transactions charged to a card use the credit-card billing-cycle logic). That's expected. Don't add indirection just to avoid it.

## Adding or changing an endpoint

1. Copy the closest existing file in `src/modules/<resource>/routes/`. Each file exports one `async function <name>(app: FastifyInstance)` that calls `app.withTypeProvider<ZodTypeProvider>().<method>(path, { onRequest, schema }, handler)`.
2. Protected routes use `onRequest: [app.authenticate]` and `security: [{ bearerAuth: [] }]`. The user id is `request.user.sub`.
3. Declare the whole contract in `schema`: `tags`, `summary`, `params`/`querystring`/`body`, and **every** status code the handler can send in `response` (reuse `errorResponseSchema` from `http/schemas/common.ts`). Don't call `.parse()` by hand in handlers: Fastify already validated the input.
4. Scope every Prisma query by `userId`. Look a resource up with `findFirst({ where: { id, userId } })` and return `404` if it's missing.
5. Return DTOs through the module's `serialize*` helpers. Never return raw Prisma rows: `Decimal` → number, signed amounts, lowercase enums and similar mapping happen there.
6. Register the route in `src/app.ts` inside the `/api/v1` block. That list is the index of the API, so keep it explicit, with no autoloading.
7. Map known Prisma errors to HTTP codes where it makes sense (e.g. `P2002` unique violation → `409`). Rethrow everything else: the global error handler logs it, reports it to Sentry and returns a generic 500.
8. Where one status code has several causes, include a machine-readable `code` in the body so the frontend can branch on it.
9. Add integration tests in `tests/integration/routes/`. If the response shape, an error code or an input bound changed, update the frontend mirror (see the "API contract" rule in `../AGENTS.md`).

## Database and migrations

- Edit `prisma/schema.prisma`, then create a migration with a descriptive snake_case name:
  `npx prisma migrate dev --name <what_changed>` (add `--create-only` to review or edit the SQL before applying).
- Migrations are committed and applied in production with `prisma migrate deploy`. Never edit a migration that has already shipped: add a new one.
- When existing rows need a value, write the backfill in the migration SQL itself.
- Column and table names are snake_case through `@map`/`@@map`, and fields are camelCase in Prisma.
- Use `Decimal` for money. Prefer plain `String` plus Zod validation over Prisma enums when the allowed set is a UI concern likely to grow (see the comments in the schema).
- Explain non-obvious fields with comments in the schema, as the existing fields do.
- Don't reset or wipe the local dev database (see `../AGENTS.md`).

## Domain notes worth knowing before editing

- **Recurring and installment transactions** are stored as real `Transaction` rows. Recurring occurrences are *materialized lazily* on read from the series rule (no cron). Read `modules/transactions/` before touching anything date-related.
- **Credit card bills** are derived from billing cycles (`modules/credit-cards/billing-cycle.ts`). Paying a bill creates a real expense transaction under a backend-managed system category. Purchases are checked against available credit.
- **Categories** are per-user rows seeded at signup. Each kind has one undeletable fallback category, and system categories can't be edited by users.
- **Shared expenses** (`modules/shared-expenses/`): one `SharedExpense` row per expense row and friend, holding copies of the expense's description, date and amount. Anything that edits or deletes a transaction has to keep its unpaid shares in step (`updateShares` in `shares.ts`) and leave the paid ones alone. Anything that changes shares takes `lockExpense` first. The income and expense a payment creates carry `settledShareId`, are read-only, and are only written by `payments.ts`. Broken rules are thrown as a `ShareError` (a `RuleError`, see `http/rule-error.ts`), which rolls the transaction back and which `app.ts` turns into the response.
- **Envelopes** (`modules/envelopes/`): money put away. There's no stored total: `ledger.ts` (`replay`, a pure function) works out everything about an envelope by going through its `EnvelopeEntry` rows and the CDI day by day. Yield and taxes are derived there too, never stored, so any change to the entries or the rules applies to the whole history. A deposit or withdrawal also has a read-only `Transaction` carrying `envelopeEntryId`, written only by `entries.ts`: it moves the month's balance but is neither income nor spending, so anything that sums transactions by type has to leave those rows out. Everything that changes entries gets the rates first (`prepareLedger`, outside the database transaction since it may use the network), locks the envelope, and ends with `assertValidHistory`, because an envelope can't have been below zero on any date.
- **Shared envelopes** (`modules/envelopes/sharing.ts`, `shared-view.ts`): each person's part is an ordinary `Envelope` of their own, and a `SharedEnvelope` ties them together and holds the name, goal and manager. Everything about money works on a part without knowing it's shared. Whatever changes who's in it locks the `SharedEnvelope` before any member's envelope. What members see of each other is decided only in `shared-view.ts`.
- **Emergency envelope** (`modules/envelopes/emergency.ts`): `User.emergencyEnvelopeId`, so there's at most one, and deleting it clears the mark. The goal suggested for a new one comes from `modules/transactions/typical-spending.ts`, which says what a typical month costs the user. It isn't the sum of each month's "spent": card purchases count on the day they were made instead of with the bill, and only the user's own part of a shared expense does.
- **Dashboard** (`modules/dashboard/`): only reads, and nothing it works out is stored. Each part is a pure function with its own file, and the routes load the rows once and hand them over. There are two endpoints on purpose. `/dashboard/commitments` is the page's headline and can't wait for `/dashboard/insights`, which needs the CDI and so, sometimes, the Central Bank. The insights come together because the page's layout depends on which ones exist. What counts as spent comes from `ownExpenses` (`modules/transactions/own-expenses.ts`) and what "usual" means from `typical-spending.ts`: use them for any new number, so that the cards agree with each other. "Already spoken for" is the exception, with full amounts on the day they leave the account.
- **CDI rates** (`modules/envelopes/cdi-*.ts`): one row per business day in `cdi_rates`. A migration brought all of them until December 2026, and the newer ones are copied from the Central Bank's API (SGS series 12) on the next read that needs them. The API is slow for old dates, sometimes fails, and its firewall has refused some cloud networks since December 2026 (403, or a "Request Rejected" page with a 200), so never depend on it answering. A refused request is tried again with a second, bare client (`cdi-source.ts`), and whichever gets through is kept: Node's `fetch` announces itself as `node` and adds browser headers, which firewalls tend to count against it. A failure waits 10 minutes before the next attempt, a block 6 hours, and Sentry only hears of it once more than 3 business days are missing: until then the last known rate is a close guess. Tax rules, with the law behind each one, are in `tax.ts`.
- Dates and cycle boundaries are easy to get off by one. Unit test that logic directly and integration test the endpoint.

## Testing

Read `../.claude/skills/fastify-prisma-testing/SKILL.md` before writing tests. The essentials:

- Prefer integration tests: `app.inject()` against `/api/v1/...`, real Postgres, assertions on status code and JSON body. Don't mock Prisma.
- Each file calls `app.ready()`/`app.close()` and `resetDatabase()` in `beforeEach`. Build data with the factories in `tests/setup/factories.ts`, and add new factories there when needed.
- Get an auth header with `app.jwt.sign({ sub: user.id })`.
- Always test the isolation case: another user's resource returns 404.
- Use `TEST_USER_PASSWORD` from the factories rather than new password literals (GitGuardian scans the repo).
- Rate limiting is disabled when `NODE_ENV=test`. It is tested separately in `tests/unit/rate-limit.test.ts`.

## Environment

The variables are validated in `src/env/index.ts` and listed in `.env.example`. A new variable must be added to both, with a comment explaining it. Production-only requirements go in the schema's refinement.

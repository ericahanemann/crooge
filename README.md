# Crooge

Get croogy. Control your finances.

A personal finance app — Next.js frontend, Fastify + Prisma + Postgres backend.

## Prerequisites

- Node.js 24 (see `.nvmrc` in `frontend/` and `backend/`)
- Docker (for the local Postgres instance used by the backend)

## Running on a fresh environment

### 1. Clone and pick a Node version

```bash
git clone <repo-url>
cd crooge
npm install                   # root tooling: concurrently, plus the git pre-commit hook (husky + lint-staged)
```

### 2. Backend

`backend/.env` is gitignored, so every fresh clone/environment needs its own copy:

```bash
cd backend
npm install

JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")

cat > .env << EOF
NODE_ENV=dev
PORT=3333
DATABASE_URL=postgresql://docker:docker@localhost:5432/crooge
JWT_SECRET=$JWT_SECRET
FRONTEND_URL=http://localhost:3000
EOF

docker compose up -d          # starts local Postgres
npx prisma generate           # generates the Prisma client (also gitignored)
npx prisma migrate deploy     # applies committed migrations
npm run dev                   # http://localhost:3333
```

### 3. Frontend

`frontend/.env.local` is gitignored too — it just needs to point at wherever the backend from step 2 is reachable:

```bash
cd frontend
npm install

cat > .env.local << EOF
NEXT_PUBLIC_API_URL=http://localhost:3333
EOF

npm run dev                   # http://localhost:3000
```

If frontend and backend are exposed on different hosts (e.g. separate forwarded ports in Codespaces), update `NEXT_PUBLIC_API_URL` above and the backend's `FRONTEND_URL` (step 2) to match each other's actual origins — the backend's CORS check and the frontend's auth cookie both depend on these matching reality.

In production, also set `SITE_URL` to the public origin the app is served from (e.g. `https://crooge.example.com`). It must be present **at build time**: the prerendered `sitemap.xml` and `robots.txt`, canonical links and link-preview images all use it, and without it they point at `http://localhost:3000`. `SERVER_ACTIONS_ALLOWED_ORIGIN` (the same host, without the scheme) is needed too, or every form submit is rejected (see `frontend/next.config.ts`).

## Day-to-day: running everything at once

Once both `.env` files exist (one-time setup above), install the root tooling and use the root `dev` script instead of starting Postgres/backend/frontend by hand:

```bash
npm install            # installs concurrently (runs both dev servers) and the git pre-commit hook
npm run dev             # starts Postgres, waits for it, then runs backend + frontend together
```

This runs `docker compose up`, waits for Postgres to accept connections, then runs the backend and frontend dev servers together (via `concurrently`) — backend at `http://localhost:3333`, frontend at `http://localhost:3000`. `Ctrl+C` stops both dev servers; Postgres keeps running in the background (`npm run services:stop` or `services:down` to also stop it).

Other root scripts:

```bash
npm run services:up     # start Postgres only (docker compose up -d)
npm run services:stop   # stop the Postgres container, keep it around
npm run services:down   # stop and remove the Postgres container + network
```

## Other useful commands (run inside `backend/` or `frontend/`)

```bash
npm run typecheck     # tsc --noEmit
npm run lint          # Biome check (format + lint + import order)
npm run format        # Biome format --write
```

## Quality gates

- **Pre-commit hook (local).** `npm install` at the repo root installs a husky `pre-commit` hook that runs lint-staged. For every staged file inside `frontend/` or `backend/`, it runs `biome check --write` with that package's Biome. Fixable problems (formatting, import order, safe lint fixes) are fixed and re-staged. Anything else blocks the commit. Root-level files aren't checked. Skip the hook in an emergency with `git commit --no-verify`, and CI still runs the full checks.
- **CI (remote).** On every PR and every push to `main`, GitHub Actions runs `biome ci` and the typecheck (`.github/workflows/linting.yml`), plus the backend and frontend unit/integration tests (`testing.yml`). E2E (`e2e.yml`) is run by hand from the Actions tab.

If the hook can't find `node` when you commit from a GUI client (VS Code's Source Control, for example) and Node comes from nvm, put the nvm loader in `~/.config/husky/init.sh`, which husky sources before every hook:

```sh
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
```

import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Each worker is a full Chromium on top of `next start` and the backend —
  // Playwright's default (half the cores) runs out of memory locally long
  // before it runs out of CPU. CI keeps the default.
  workers: process.env.CI ? undefined : 2,
  retries: process.env.CI ? 2 : 0,
  // These specs drive whole journeys (sign up, then several dialog
  // round-trips against a real backend), so the 30s default is tight.
  timeout: 60_000,
  webServer: [
    {
      // Real disposable Postgres + real Fastify API — see
      // `backend/tests/e2e-server.ts`. Started first; the frontend build
      // below only starts once this responds.
      command: "npm run test:e2e:server",
      cwd: "../backend",
      // `/health` on purpose: Playwright only counts 2xx, 3xx and 400–403 as
      // ready. A business route breaks this whenever it moves (it 404s), as
      // `/categories` did when the API moved under `/api/v1`.
      url: "http://localhost:3333/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      // Default (`stdout: "ignore"`) only surfaces this process's output if
      // it fails to *start* — a request that hangs or errors once the
      // server is already up and "ready" is otherwise invisible in CI,
      // where there's no way to attach and watch it live.
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      // Building (not `next dev`) catches build-only failures and matches
      // what actually ships. `next build` alone measured ~2min in this
      // sandbox (Turbopack compile + typecheck + static generation) —
      // give real headroom above that rather than a tight timeout.
      command: "npm run build && npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});

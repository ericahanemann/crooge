/**
 * Checks every page in budgets.cjs against its Lighthouse budgets, on a mobile
 * and a desktop run, and prints a table of the results (also to the GitHub job
 * summary). Exits 1 when a page misses a budget.
 *
 * Needs both servers running first, the way .github/workflows/lighthouse.yml
 * starts them: a production build of the frontend (`npm run build && npm run
 * start`; `next dev` numbers mean nothing) and the test backend (`npm run
 * test:e2e:server` in backend/, on a throwaway Postgres). It signs up a fresh
 * account with months of data first, because empty pages look faster than the
 * ones people actually use.
 *
 * On WSL, set CHROME_PATH (e.g. /usr/bin/google-chrome-stable): Lighthouse's
 * launcher looks for the Windows Chrome there.
 */
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import budgets from "./budgets.cjs";

const { PAGES, BUDGETS } = budgets;
const here = path.dirname(fileURLToPath(import.meta.url));
const frontendDir = path.dirname(here);
const lhciBin = path.join(frontendDir, "node_modules", ".bin", "lhci");
// lhci keeps its results in .lighthouseci under the folder it runs in. On WSL,
// chrome-launcher also leaves its Chrome profiles there, as folders named
// C:\Users\… (it assumes a Windows Chrome), which `next dev` then fails to
// read. One ignored folder holds both.
const workDir = path.join(here, ".work");
const config = path.join(here, "lighthouserc.cjs");
const baseUrl = process.env.CROOGE_LH_BASE_URL ?? "http://localhost:3000";
const apiUrl = `${process.env.CROOGE_LH_API_URL ?? "http://localhost:3333"}/api/v1`;
// Only ever sent to the throwaway test backend.
const password = "correct-horse-1!";

async function api(pathname, { method = "GET", body, token } = {}) {
  const response = await fetch(apiUrl + pathname, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(
      `${method} ${pathname} answered ${response.status}: ${text}`,
    );
  }
  return text ? JSON.parse(text) : null;
}

async function signIn(email) {
  const request = () =>
    api("/sessions", { method: "POST", body: { email, password } });
  // After minutes of audits, the first request can go out on a kept-alive
  // connection the backend has just closed (fetch fails with EPIPE). A second
  // session does no harm, so one retry on a network error is safe here.
  const { accessToken } = await request().catch((error) => {
    if (!(error instanceof TypeError)) throw error;
    return request();
  });
  return accessToken;
}

/**
 * A month like a real one: income, a rent, groceries, card purchases, savings.
 * And a few simpler ones before it, which the dashboard compares it with.
 */
async function seedAccount() {
  const email = `lighthouse-${Date.now()}@example.test`;
  await api("/users", {
    method: "POST",
    body: {
      name: "Lighthouse",
      email,
      password,
      categories: [
        { kind: "income", label: "Salary", icon: "banknote" },
        { kind: "income", label: "Other", icon: "tag", isFallback: true },
        { kind: "expense", label: "Home", icon: "home" },
        { kind: "expense", label: "Groceries", icon: "shopping-cart" },
        { kind: "expense", label: "Food", icon: "utensils" },
        { kind: "expense", label: "Transport", icon: "car" },
        { kind: "expense", label: "Shopping", icon: "shopping-bag" },
        { kind: "expense", label: "Other", icon: "tag", isFallback: true },
      ],
    },
  });
  const token = await signIn(email);
  const categories = await api("/categories", { token });
  const categoryId = (kind, label) =>
    categories.find((c) => c.kind === kind && c.label === label).id;

  const now = new Date();
  /** A day of this month, up to today, or of an earlier one. */
  const day = (d, monthsAgo = 0) =>
    new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - monthsAgo,
        monthsAgo > 0 ? d : Math.min(d, now.getUTCDate()),
      ),
    )
      .toISOString()
      .slice(0, 10);

  const card = await api("/credit-cards", {
    method: "POST",
    token,
    body: {
      name: "Nubank",
      brand: "mastercard",
      limit: 8000,
      closingDay: 5,
      dueDay: 12,
    },
  });
  const onCard = { paymentMethod: "credit", creditCardId: card.id };

  const income = (label, description, amount, date) =>
    api("/transactions", {
      method: "POST",
      token,
      body: {
        type: "income",
        description,
        amount,
        date,
        category: categoryId("income", label),
      },
    });
  const expense = (label, description, amount, date, extra = {}) =>
    api("/transactions", {
      method: "POST",
      token,
      body: {
        type: "expense",
        description,
        amount,
        date,
        category: categoryId("expense", label),
        paymentMethod: "debit_pix",
        ...extra,
      },
    });

  await income("Salary", "Salary", 6500, day(1));
  await income("Other", "Freelance job", 350, day(10));
  await expense("Home", "Rent", 1800, day(1), {
    timing: "recurring",
    frequency: "monthly",
  });
  await expense("Groceries", "Weekly market run", 412.35, day(3));
  await expense("Food", "Lunch with Ana", 64.9, day(5));
  await expense("Transport", "Fuel", 89.9, day(8));
  await expense("Groceries", "Weekly market run", 289.9, day(10));
  await expense("Food", "Dinner out", 128, day(12));
  await expense("Transport", "Ride home", 32, day(15));
  await expense("Groceries", "Weekly market run", 356.2, day(17));
  await expense("Food", "Coffee and cake", 45.5, day(19));
  await expense("Shopping", "New headphones", 899.7, day(6), {
    ...onCard,
    timing: "installments",
    installments: 3,
  });
  await expense("Food", "Groceries delivery", 156.8, day(14), onCard);
  await expense("Shopping", "Running shoes", 349.9, day(20), onCard);

  for (const monthsAgo of [4, 3, 2, 1]) {
    const past = (d) => day(d, monthsAgo);
    await income("Salary", "Salary", 6500, past(1));
    await expense("Groceries", "Weekly market run", 640, past(1));
    await expense("Transport", "Fuel", 210, past(1));
    await expense("Food", "Dinner out", 180, past(2));
    await expense("Food", "Coffee", 12.5, past(1));
    await expense("Food", "Lunch", 34.9, past(3));
  }

  await api("/envelopes", {
    method: "POST",
    token,
    body: {
      name: "Emergency",
      emergency: true,
      goal: { amount: 12000 },
      starting: { amount: 7900, date: day(1) },
      yield: { cdiPercent: 100, investment: "cdb" },
    },
  });
  const envelope = await api("/envelopes", {
    method: "POST",
    token,
    body: {
      name: "Trip to Japan",
      goal: { amount: 10000 },
      starting: { amount: 1500, date: day(31) },
    },
  });
  await api(`/envelopes/${envelope.id}/entries`, {
    method: "POST",
    token,
    body: { kind: "deposit", amount: 500, date: day(31) },
  });

  return email;
}

function lhci(args, env) {
  const { status } = spawnSync(lhciBin, args, {
    cwd: workDir,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  return status ?? 1;
}

// A page that bounced to /signin (a refused or expired session) would be
// audited as the sign-in page, and pass for the wrong reason.
function checkEveryPageLoaded() {
  const dir = path.join(workDir, ".lighthouseci");
  for (const file of readdirSync(dir)) {
    if (!file.startsWith("lhr-") || !file.endsWith(".json")) continue;
    const lhr = JSON.parse(readFileSync(path.join(dir, file), "utf8"));
    const requested = new URL(lhr.requestedUrl).pathname;
    if (lhr.runtimeError) {
      throw new Error(`${requested} didn't load: ${lhr.runtimeError.message}`);
    }
    const landed = new URL(lhr.finalDisplayedUrl).pathname;
    if (landed !== requested) {
      throw new Error(`${requested} ended on ${landed}, so it wasn't audited`);
    }
  }
}

function results(outputDir, run) {
  const manifest = JSON.parse(
    readFileSync(path.join(outputDir, "manifest.json"), "utf8"),
  );
  return manifest
    .filter((entry) => entry.isRepresentativeRun)
    .map((entry) => {
      const lhr = JSON.parse(readFileSync(entry.jsonPath, "utf8"));
      const page = new URL(entry.url).pathname;
      const metric = (id) => lhr.audits[id].numericValue;
      return {
        run,
        page,
        performance: lhr.categories.performance.score,
        lcpMs: metric("largest-contentful-paint"),
        cls: metric("cumulative-layout-shift"),
        tbtMs: metric("total-blocking-time"),
        accessibility: lhr.categories.accessibility.score,
        bestPractices: lhr.categories["best-practices"].score,
        seo: PAGES.signedOut.includes(page)
          ? lhr.categories.seo.score
          : undefined,
      };
    });
}

function table(rows) {
  const miss = (ok, text) => (ok ? String(text) : `**${text}** (miss)`);
  const score = (value, min) =>
    value === undefined ? "n/a" : miss(value >= min, Math.round(value * 100));
  const lines = [
    "## Lighthouse",
    "",
    `Budgets (median of 3 runs): performance ≥ ${BUDGETS.performance * 100}, LCP ≤ ${BUDGETS.lcpMs / 1000} s, CLS ≤ ${BUDGETS.cls}, TBT ≤ ${BUDGETS.tbtMs} ms, accessibility ≥ ${BUDGETS.accessibility * 100}, best practices ≥ ${BUDGETS.bestPractices * 100}, SEO ≥ ${BUDGETS.seo * 100} on signed-out pages. Full reports: the lighthouse-reports artifact.`,
    "",
    "| Run | Page | Performance | LCP | CLS | TBT | Accessibility | Best practices | SEO |",
    "|---|---|---|---|---|---|---|---|---|",
    ...rows
      .map((r) =>
        [
          r.run,
          r.page,
          score(r.performance, BUDGETS.performance),
          miss(r.lcpMs <= BUDGETS.lcpMs, `${(r.lcpMs / 1000).toFixed(1)} s`),
          miss(r.cls <= BUDGETS.cls, r.cls.toFixed(3)),
          miss(r.tbtMs <= BUDGETS.tbtMs, `${Math.round(r.tbtMs)} ms`),
          score(r.accessibility, BUDGETS.accessibility),
          score(r.bestPractices, BUDGETS.bestPractices),
          score(r.seo, BUDGETS.seo),
        ].join(" | "),
      )
      .map((line) => `| ${line} |`),
    "",
  ];
  return lines.join("\n");
}

rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir);
const email = await seedAccount();
const rows = [];
let missed = false;
for (const run of ["mobile", "desktop"]) {
  const env = { CROOGE_LH_FORM_FACTOR: run, CROOGE_LH_BASE_URL: baseUrl };
  if (lhci(["collect", `--config=${config}`], env) !== 0) {
    throw new Error(`Lighthouse couldn't audit the signed-out pages (${run})`);
  }
  for (const page of PAGES.signedIn) {
    // A fresh session for every page: an access token lasts 15 minutes, less
    // than three audits of every signed-in page can take on a CI runner.
    const signedIn = {
      ...env,
      CROOGE_LH_PAGE: page,
      CROOGE_LH_ACCESS_TOKEN: await signIn(email),
    };
    if (lhci(["collect", `--config=${config}`, "--additive"], signedIn) !== 0) {
      throw new Error(`Lighthouse couldn't audit ${page} (${run})`);
    }
  }
  checkEveryPageLoaded();
  if (lhci(["assert", `--config=${config}`], env) !== 0) missed = true;
  const outputDir = path.join(here, "reports", run);
  lhci(["upload", "--target=filesystem", `--outputDir=${outputDir}`], env);
  rows.push(...results(outputDir, run));
}

const summary = table(rows);
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
process.exitCode = missed ? 1 : 0;

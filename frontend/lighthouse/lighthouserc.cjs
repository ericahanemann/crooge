/**
 * Lighthouse CI config. Don't run `lhci` with it by hand: `run.mjs` calls it
 * once per form factor for the signed-out pages, then once per signed-in page
 * with a fresh session, passing what changes through the environment. Not as
 * LHCI_* variables: lhci reads every one of those as a flag of its own
 * (LHCI_PRESET would become `lhci assert --preset`).
 */
const { PAGES, BUDGETS } = require("./budgets.cjs");

const baseUrl = process.env.CROOGE_LH_BASE_URL ?? "http://localhost:3000";
const desktop = process.env.CROOGE_LH_FORM_FACTOR === "desktop";
const signedInPage = process.env.CROOGE_LH_PAGE;
const token = process.env.CROOGE_LH_ACCESS_TOKEN;

// One run can be off by a lot (a GC pause, a slow disk), so every budget is
// checked against the median of three runs, never the best or worst one.
const median = { aggregationMethod: "median-run" };

module.exports = {
  ci: {
    collect: {
      url: (signedInPage ? [signedInPage] : PAGES.signedOut).map(
        (page) => baseUrl + page,
      ),
      // CROOGE_LH_RUNS=1 gives a quick local look; budgets only count with 3.
      numberOfRuns: Number(process.env.CROOGE_LH_RUNS ?? 3),
      settings: {
        ...(desktop ? { preset: "desktop" } : {}),
        // Ubuntu 24.04 (GitHub's runners) blocks the user namespaces Chrome's
        // sandbox needs. These are our own pages on a throwaway server.
        chromeFlags: "--no-sandbox",
        // The session is an httpOnly cookie set by the Next.js server, so the
        // audit sends it as a header instead of signing in through the form.
        ...(signedInPage
          ? { extraHeaders: { Cookie: `access_token=${token}` } }
          : {}),
      },
    },
    assert: {
      assertMatrix: [
        {
          matchingUrlPattern: ".*",
          assertions: {
            "categories:performance": [
              "error",
              { minScore: BUDGETS.performance, ...median },
            ],
            "largest-contentful-paint": [
              "error",
              { maxNumericValue: BUDGETS.lcpMs, ...median },
            ],
            "cumulative-layout-shift": [
              "error",
              { maxNumericValue: BUDGETS.cls, ...median },
            ],
            "total-blocking-time": [
              "error",
              { maxNumericValue: BUDGETS.tbtMs, ...median },
            ],
            "categories:accessibility": [
              "error",
              { minScore: BUDGETS.accessibility, ...median },
            ],
            "categories:best-practices": [
              "error",
              { minScore: BUDGETS.bestPractices, ...median },
            ],
          },
        },
        {
          matchingUrlPattern: `(${PAGES.signedOut.join("|")})$`,
          assertions: {
            "categories:seo": ["error", { minScore: BUDGETS.seo, ...median }],
          },
        },
      ],
    },
  },
};

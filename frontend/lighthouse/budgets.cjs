/**
 * What Lighthouse audits and what every page has to score, on both the mobile
 * run (a mid-range phone on slow 4G) and the desktop run. `lighthouserc.cjs`
 * turns these into assertions and `run.mjs` prints them next to the results,
 * so this file is the one place to read or change a budget.
 *
 * The timing budgets are Google's "good" Core Web Vitals. Lighthouse can't
 * measure INP without a person interacting, so Total Blocking Time stands in
 * for it, as Google recommends for lab tests.
 */
const PAGES = {
  // Audited without a session: a signed-in visitor gets redirected away.
  signedOut: ["/en/signin"],
  // Audited with the seeded account's session cookie (see run.mjs).
  signedIn: [
    "/en",
    "/en/monthly",
    "/en/credit-cards/current-bill",
    "/en/credit-cards/bills-summary",
    "/en/savings",
    "/en/friends",
    "/en/profile",
  ],
};

const BUDGETS = {
  performance: 0.9,
  accessibility: 1,
  bestPractices: 0.95,
  // Signed-out pages only: everything behind sign-in is noindex on purpose,
  // which Lighthouse's SEO category counts against it.
  seo: 0.9,
  lcpMs: 2500,
  cls: 0.1,
  tbtMs: 200,
};

module.exports = { PAGES, BUDGETS };

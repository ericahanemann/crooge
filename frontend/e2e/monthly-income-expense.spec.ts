import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("the balance comes in the first HTML, not streamed in after it", async ({
  page,
}) => {
  await signUpAndLand(page);

  // `page.request` sends the session cookie the browser got at sign-up.
  const response = await page.request.get("/en/monthly");
  const html = await response.text();

  // React streams each Suspense boundary that wasn't ready in time as a
  // `<div hidden id="S:…">` after the first part of the document, and shows
  // it no sooner than 300ms after the first paint. The balance is the page's
  // largest element, so it has to come before any of them. `>BALANCE<` is the
  // label's markup: the same text also sits in Next's inline RSC payload.
  const streamed = html.indexOf('<div hidden id="S:');
  const firstHtml = streamed === -1 ? html : html.slice(0, streamed);
  expect(firstHtml).toContain(">BALANCE<");
});

test("adding a one-time income and a one-time expense updates the monthly summary", async ({
  page,
}) => {
  await signUpAndLand(page);
  await page.goto("/monthly");

  await page.getByRole("button", { name: "+ ADD INCOME" }).click();
  await page.getByLabel("NAME").fill("Freelance work");
  await page.getByLabel("AMOUNT").fill("1000");
  await page.getByRole("combobox").click();
  await page.getByText("SALARY").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // Assert on the transaction row's signed amount ("+R$…"/"-R$…") rather than
  // the bare figure: the summary cards above the list show the same number
  // unsigned, so a bare "R$1.000,00" matches the balance and the
  // income-this-month totals too.
  await expect(page.getByText("Freelance work")).toBeVisible();
  await expect(page.getByText("+R$1.000,00")).toBeVisible();

  await page.getByRole("button", { name: "+ ADD EXPENSE" }).click();
  await page.getByLabel("NAME").fill("Groceries");
  await page.getByLabel("AMOUNT").fill("150");
  await page.getByRole("combobox").click();
  await page.getByText("FOOD").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // "Groceries" is also a category, listed in the dialog while it fades out.
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Groceries")).toBeVisible();
  await expect(page.getByText("-R$150,00")).toBeVisible();
  // balance = 1000 - 150
  await expect(page.getByText("R$850,00").first()).toBeVisible();
});

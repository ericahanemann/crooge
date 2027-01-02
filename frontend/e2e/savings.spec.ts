import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("money put into an envelope leaves the balance without being spent, and comes back", async ({
  page,
}) => {
  await signUpAndLand(page);

  // An income to save from.
  await page.goto("/monthly");
  await page.getByRole("button", { name: "+ ADD INCOME" }).click();
  await page.getByLabel("NAME").fill("Paycheck");
  await page.getByLabel("AMOUNT", { exact: true }).fill("1000");
  await page.getByRole("combobox").click();
  await page.getByText("SALARY").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();
  await expect(page.getByText("+R$1.000,00")).toBeVisible();

  // An envelope that already had money in it.
  await page.goto("/savings");
  await expect(page.getByText("No envelopes yet")).toBeVisible();
  await page.getByRole("button", { name: "+ NEW ENVELOPE" }).click();
  await page.getByLabel("NAME").fill("Trip");
  await page.getByLabel("ALREADY SAVED").fill("500");
  await page.getByLabel("GOAL").fill("2000");
  await page.getByRole("button", { name: "CREATE" }).click();
  await page.getByRole("link", { name: "Trip" }).click();
  await expect(page.getByText("25% of the goal")).toBeVisible();

  // Save 300, and take 100 back.
  await page.getByRole("button", { name: "ADD MONEY" }).click();
  await page.getByLabel("AMOUNT", { exact: true }).fill("300");
  await page.getByRole("button", { name: "SAVE" }).click();
  await expect(page.getByText("40% of the goal")).toBeVisible();
  await page.getByRole("button", { name: "TAKE OUT" }).click();
  await page.getByLabel("AMOUNT", { exact: true }).fill("100");
  await page.getByRole("button", { name: "SAVE" }).click();
  await expect(page.getByText("35% of the goal")).toBeVisible();

  // 1000 - 300 + 100, and none of it spent. The starting amount isn't there.
  await page.goto("/monthly");
  await expect(page.getByText("R$800,00")).toBeVisible();
  await expect(page.getByText("R$0,00").first()).toBeVisible();
  await expect(page.getByText("Trip")).toHaveCount(2);
  await expect(page.getByRole("link", { name: /^SAVED/ })).toContainText(
    "R$300,00",
  );

  // Take the rest, which turned out to be a bit more, then put it away.
  await page.getByRole("link", { name: /^FROM SAVINGS/ }).click();
  await page.getByRole("link", { name: "Trip" }).click();
  await page.getByRole("button", { name: "TAKE OUT" }).click();
  await page.getByRole("checkbox", { name: "Take everything out" }).click();
  await page.getByLabel("YOU RECEIVED").fill("710");
  await page.getByRole("button", { name: "SAVE" }).click();
  await expect(page.getByText("+R$10,00").first()).toBeVisible();
  await page.getByRole("button", { name: "Archive envelope" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "ARCHIVE" })
    .click();
  await expect(page.getByRole("button", { name: "REOPEN" })).toBeVisible();
  await page.getByRole("link", { name: "ALL ENVELOPES" }).click();
  await expect(
    page.getByRole("button", { name: "ARCHIVED (1)" }),
  ).toBeVisible();
});

test("an envelope that follows the CDI grows by itself, and pays its tax on the way out", async ({
  page,
}) => {
  await signUpAndLand(page);
  const longAgo = new Date(Date.now() - 200 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  await page.goto("/savings");
  await page.getByRole("button", { name: "+ NEW ENVELOPE" }).click();
  await page.getByLabel("NAME").fill("Emergency fund");
  await page.getByLabel("ALREADY SAVED").fill("10000");
  await page.getByLabel("AS OF").fill(longAgo);
  await page.getByLabel("% OF CDI").fill("110");
  await page.getByRole("button", { name: "CREATE" }).click();
  // Money from 200 days ago is already several months of history.
  await expect(page.getByText("LAST 12 MONTHS")).toBeVisible();
  await page.getByRole("link", { name: "Emergency fund" }).click();

  await expect(page.getByText(/110% of CDI · [\d.]+% a year/)).toBeVisible();
  await expect(page.getByText("YIELD", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "TAKE OUT" }).click();
  await page.getByLabel("AMOUNT", { exact: true }).fill("1000");
  await expect(page.getByText(/more goes to taxes/)).toBeVisible();
  await page.getByRole("button", { name: "SAVE" }).click();

  // The tax left the envelope, and only the 1000 reached the month.
  await expect(page.getByText("ESTIMATED TAX")).toBeVisible();
  await page.goto("/monthly");
  await expect(page.getByRole("link", { name: /^FROM SAVINGS/ })).toContainText(
    "R$1.000,00",
  );
});

test("the emergency fund is created from its own card, and can move to another envelope", async ({
  page,
}) => {
  await signUpAndLand(page);

  await page.goto("/savings");
  const create = page.getByRole("button", { name: "+ EMERGENCY FUND" });
  await create.click();
  await expect(page.getByLabel("NAME")).toHaveValue("Emergency fund");
  await page.getByRole("button", { name: "CREATE" }).click();
  await expect(page.getByRole("img", { name: "Emergency fund" })).toBeVisible();
  await expect(create).toBeHidden();

  await page.getByRole("button", { name: "+ NEW ENVELOPE" }).click();
  await page.getByLabel("NAME").fill("Trip");
  await page.getByRole("button", { name: "CREATE" }).click();
  await page.getByRole("link", { name: "Trip" }).click();
  const mark = page.getByRole("button", { name: "Use as emergency fund" });
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await mark.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "CHANGE" })
    .click();
  await expect(mark).toHaveAttribute("aria-pressed", "true");

  // Nothing is lost by turning it off, so it doesn't ask.
  await mark.click();
  await expect(mark).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("link", { name: "ALL ENVELOPES" }).click();
  await expect(create).toBeVisible();
});

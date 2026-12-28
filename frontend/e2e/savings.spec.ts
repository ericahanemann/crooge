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
  await page.getByLabel("AMOUNT").fill("1000");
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
  await page.getByLabel("AMOUNT").fill("300");
  await page.getByRole("button", { name: "SAVE" }).click();
  await expect(page.getByText("40% of the goal")).toBeVisible();
  await page.getByRole("button", { name: "TAKE OUT" }).click();
  await page.getByLabel("AMOUNT").fill("100");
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

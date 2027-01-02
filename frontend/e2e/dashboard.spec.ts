import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("the first expense brings the dashboard to life", async ({ page }) => {
  await signUpAndLand(page);
  await expect(page.getByText("NOTHING TO SHOW YET")).toBeVisible();

  await page.getByRole("button", { name: "+ ADD EXPENSE" }).click();
  await page.getByRole("button", { name: "RECURRING" }).click();
  await page.getByLabel("AMOUNT", { exact: true }).fill("1200");
  await page.getByLabel("NAME").fill("Rent");
  await page.getByRole("combobox", { name: "CATEGORY" }).click();
  await page.getByText("HOUSING").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // The rent is the whole headline, this month and in the next ones.
  const headline = page.getByRole("group").filter({
    has: page.getByRole("heading", { name: "ALREADY SPOKEN FOR" }),
  });
  await expect(headline).toContainText("R$1.200,00");
  await expect(page.getByText("NOTHING TO SHOW YET")).toBeHidden();
  const months = page.getByRole("img", { name: /: R\$1\.200,00$/ });
  await expect(months).toHaveCount(6);
  await expect(
    page.getByRole("region", { name: "RECURRING, PER YEAR" }),
  ).toContainText("R$14.400,00");

  // What it means is there for whoever asks, with the mouse or the keyboard.
  const hint = headline.getByRole("tooltip", { includeHidden: true });
  await expect(hint).toBeHidden();
  await headline.hover();
  await expect(hint).toBeVisible();
  await page.getByRole("heading", { name: "DASHBOARD" }).hover();
  await expect(hint).toBeHidden();
  await months.first().press("Shift+Tab");
  await expect(hint).toBeVisible();
});

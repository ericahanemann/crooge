import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("registering a card, making a purchase, and paying the current bill", async ({
  page,
}) => {
  await signUpAndLand(page);
  await page.goto("/credit-cards/current-bill");

  await expect(page.getByText("NO CARDS YET")).toBeVisible();
  await page.getByRole("button", { name: "+ ADD NEW CARD" }).click();
  await page.getByLabel("CARD NAME").fill("Nubank");
  await page.getByLabel("LIMIT").fill("1000");
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // The card name renders more than once: the card visual is duplicated for
  // the mobile/desktop breakpoints (only one is shown at a time) and the card
  // selector repeats it, so scope to the first rather than matching them all.
  await expect(
    page.getByText("Nubank").filter({ visible: true }).first(),
  ).toBeVisible();

  await page.getByRole("button", { name: "ADD TRANSACTION" }).click();
  await page.getByLabel("NAME").fill("Dinner");
  await page.getByRole("textbox", { name: "AMOUNT" }).fill("50");
  await page.getByRole("combobox").click();
  await page.getByText("FOOD").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  await expect(page.getByText("Dinner")).toBeVisible();
  await expect(page.getByText("R$50,00").first()).toBeVisible();

  await page.getByRole("button", { name: "ADD TRANSACTION" }).click();
  await page.getByRole("button", { name: "PAYMENT" }).click();
  await page.getByRole("textbox", { name: "AMOUNT" }).fill("50");
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // used-credit drops back to 0 once the bill is paid
  await expect(page.getByText("R$0,00").first()).toBeVisible();
});

test("a large bill stays inside its card on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUpAndLand(page);
  await page.goto("/credit-cards/current-bill");

  await page.getByRole("button", { name: "+ ADD NEW CARD" }).click();
  await page.getByLabel("CARD NAME").fill("Nubank");
  await page.getByLabel("LIMIT").fill("900000");
  await page.getByLabel("CLOSING DAY").fill("1");
  await page.getByLabel("DUE DAY").fill("10");
  await page.getByRole("button", { name: "ADD", exact: true }).click();

  // The 15th is always past the closing day, so this lands on the bill due on
  // the 10th of the month after.
  const now = new Date();
  const month = (offset: number) => {
    const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  };
  await page.getByRole("button", { name: "ADD TRANSACTION" }).click();
  await page.getByLabel("NAME").fill("Kitchen renovation");
  await page.getByRole("textbox", { name: "AMOUNT" }).fill("123456,78");
  await page.getByLabel("DATE").fill(`${month(0)}-15`);
  await page.getByRole("combobox").click();
  await page.getByText("FOOD").click();
  await page.getByRole("button", { name: "ADD", exact: true }).click();
  await expect(page.getByText("Kitchen renovation")).toBeVisible();

  await page.goto(`/monthly?month=${month(1)}`);
  const amount = await page
    .getByText("R$123.456,78", { exact: true })
    .first()
    .boundingBox();
  // Right-aligned in the same card, so both end at its padding.
  const details = await page
    .getByRole("link", { name: "VIEW DETAILS" })
    .boundingBox();
  if (!amount || !details) throw new Error("the card section isn't visible");
  expect(amount.x + amount.width).toBeLessThanOrEqual(
    details.x + details.width + 1,
  );
});

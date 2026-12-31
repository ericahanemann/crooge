import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("an address that doesn't exist answers in the page's language", async ({
  page,
}) => {
  await signUpAndLand(page);

  await page.goto("/pt-BR/nao-existe");
  await expect(page.getByText("PÁGINA NÃO ENCONTRADA")).toBeVisible();

  await page.goto("/en/no/such/page");
  await expect(page.getByText("PAGE NOT FOUND")).toBeVisible();
});

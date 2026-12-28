import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("two friends share an expense, and paying it settles both accounts", async ({
  page: olga,
  browser,
}) => {
  const bia = await (await browser.newContext()).newPage();
  await signUpAndLand(olga, "Olga");
  const biaEmail = await signUpAndLand(bia, "Bia");

  // Become friends.
  await olga.goto("/friends");
  await olga.getByRole("button", { name: "+ ADD FRIEND" }).click();
  await olga.getByLabel("EMAIL").fill(biaEmail);
  await olga.getByRole("button", { name: "SEND REQUEST" }).click();
  await expect(olga.getByText("PENDING", { exact: true })).toBeVisible();
  await bia.goto("/friends");
  await bia.getByRole("button", { name: "Accept" }).click();
  await expect(bia.getByText("FRIENDS (1)")).toBeVisible();

  // Olga pays R$200 and shares it. The equal split is filled in for her.
  await olga.goto("/monthly");
  await olga.getByRole("button", { name: "+ ADD EXPENSE" }).click();
  await olga.getByLabel("NAME").fill("Dinner");
  await olga.getByLabel("AMOUNT", { exact: true }).fill("200");
  await olga.getByRole("combobox").click();
  await olga.getByText("FOOD").click();
  await olga.getByRole("checkbox", { name: "Share with friends" }).click();
  await olga.getByRole("checkbox", { name: "Bia" }).click();
  await expect(olga.getByLabel("Amount for Bia")).toHaveValue("100.00");
  await olga.getByRole("button", { name: "ADD", exact: true }).click();
  await expect(
    olga.getByRole("img", { name: "Shared with Bia" }),
  ).toBeVisible();

  // Bia sees it and marks it as paid.
  await bia.goto("/friends");
  await expect(bia.getByText("of R$200,00")).toBeVisible();
  await bia.getByRole("button", { name: "MARK AS PAID" }).click();
  await bia.getByRole("combobox").click();
  await bia.getByText("FOOD").click();
  await bia.getByRole("button", { name: "CONFIRM" }).click();
  await expect(bia.getByText("Nothing to pay right now")).toBeVisible();

  // The expense is hers, and the income is Olga's.
  await bia.goto("/monthly");
  await expect(bia.getByText("Dinner")).toBeVisible();
  await expect(bia.getByText("-R$100,00").last()).toBeVisible();
  await olga.goto("/monthly");
  await expect(olga.getByText("+R$100,00")).toBeVisible();
  await expect(olga.getByText("-R$200,00")).toBeVisible();

  // Undoing it takes both back.
  await olga.goto("/friends");
  await olga.getByRole("button", { name: "PAID (1)" }).click();
  await olga.getByRole("button", { name: "UNDO" }).click();
  await olga.getByRole("dialog").getByRole("button", { name: "UNDO" }).click();
  await expect(
    olga.getByRole("button", { name: "MARK AS RECEIVED" }),
  ).toBeVisible();
  await bia.goto("/monthly");
  await expect(bia.getByText("No transactions yet")).toBeVisible();
});

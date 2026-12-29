import { expect, test } from "@playwright/test";
import { signUpAndLand } from "./helpers";

test("two friends save together, each with their own part, until one leaves", async ({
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

  // Olga shares an envelope she already had money in.
  await olga.goto("/savings");
  await olga.getByRole("button", { name: "+ NEW ENVELOPE" }).click();
  await olga.getByLabel("NAME").fill("Trip");
  await olga.getByLabel("ALREADY SAVED").fill("300");
  await olga.getByLabel("GOAL").fill("1000");
  await olga.getByRole("button", { name: "CREATE" }).click();
  await olga.getByRole("link", { name: "Trip" }).click();
  await olga.getByRole("button", { name: "Save together" }).click();
  await olga.getByRole("checkbox", { name: "Bia" }).click();
  await olga.getByRole("button", { name: "INVITE" }).click();
  // The dialog says it too, while it fades out.
  await expect(olga.getByRole("dialog")).toHaveCount(0);
  await expect(olga.getByText("Waiting for an answer")).toBeVisible();

  // Bia joins with a part of her own, and adds to it.
  await bia.goto("/friends");
  await bia.getByRole("button", { name: "JOIN" }).click();
  await bia.getByLabel("ALREADY SAVED").fill("100");
  await bia.getByRole("dialog").getByRole("button", { name: "JOIN" }).click();
  await expect(bia.getByText("All of you together")).toBeVisible();
  await expect(bia.getByText("R$400,00")).toBeVisible();
  await bia.getByRole("button", { name: "ADD MONEY" }).click();
  await bia.getByLabel("AMOUNT", { exact: true }).fill("100");
  await bia.getByRole("button", { name: "SAVE", exact: true }).click();
  await expect(bia.getByText("50% of the goal")).toBeVisible();

  // Olga sees it, but her own total and month are only hers.
  await olga.reload();
  await expect(olga.getByText("50% of the goal")).toBeVisible();
  await expect(olga.getByText("+R$100,00")).toHaveCount(2);
  await olga.goto("/savings");
  await expect(olga.getByText("R$300,00").first()).toBeVisible();
  await olga.goto("/monthly");
  await expect(olga.getByText("No transactions yet")).toBeVisible();

  // Bia leaves with her part, and Olga's goes back to being personal.
  await bia.getByRole("button", { name: "Leave shared envelope" }).click();
  await bia.getByRole("dialog").getByRole("button", { name: "LEAVE" }).click();
  await expect(bia.getByText("All of you together")).toHaveCount(0);
  await expect(bia.getByText("R$200,00").first()).toBeVisible();
  await olga.goto("/savings");
  await olga.getByRole("link", { name: "Trip" }).click();
  await expect(olga.getByText("30% of the goal")).toBeVisible();
  await expect(olga.getByText("Bia")).toHaveCount(0);
});

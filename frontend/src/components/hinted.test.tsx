import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { render } from "../../tests/setup/test-utils";
import { Hinted } from "./hinted";

// When the hint is visible is up to the CSS, which jsdom doesn't have: the
// Playwright journey checks it.
describe("Hinted", () => {
  it("describes what it's around, which the keyboard can reach", async () => {
    render(
      <Hinted hint="After taxes" labelledBy="title">
        <h2 id="title">Emergency fund</h2>
      </Hinted>,
    );
    const card = screen.getByRole("group", { name: "Emergency fund" });
    expect(card).toHaveAccessibleDescription("After taxes");

    await userEvent.tab();
    expect(card).toHaveFocus();
  });

  it("can be a drawing with a label", () => {
    render(
      <Hinted role="img" label="January: R$10,00" hint="5% of your income">
        <div />
      </Hinted>,
    );
    expect(
      screen.getByRole("img", { name: "January: R$10,00" }),
    ).toHaveAccessibleDescription("5% of your income");
  });
});

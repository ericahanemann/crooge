import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { GoalBar } from "./goal-bar";

describe("GoalBar", () => {
  it("says how far it is, and from what", () => {
    render(<GoalBar available={500} goal={{ amount: 2000 }} currency="BRL" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute(
      "aria-valuenow",
      "25",
    );
    expect(screen.getByText("of R$2.000,00")).toBeInTheDocument();
  });

  it("can end with something else than the goal", () => {
    render(
      <GoalBar
        available={500}
        goal={{ amount: 2000 }}
        currency="BRL"
        caption="R$500,00"
      />,
    );
    expect(screen.getByText("R$500,00")).toBeInTheDocument();
    expect(screen.queryByText("of R$2.000,00")).not.toBeInTheDocument();
  });
});

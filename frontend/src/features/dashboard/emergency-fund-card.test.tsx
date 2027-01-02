import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { EmergencyFundCard } from "./emergency-fund-card";

const card = () => screen.getByRole("group", { name: "EMERGENCY FUND" });

describe("EmergencyFundCard", () => {
  it("says how many months it lasts, rounded down, and how far the goal is", () => {
    render(
      <EmergencyFundCard
        fund={{ available: 7900, goal: 12000, typicalSpending: 3600 }}
        currency="BRL"
      />,
    );
    // 2.19
    expect(screen.getByText("2.1 months")).toBeInTheDocument();
    expect(screen.getByText("65% of the goal")).toBeInTheDocument();
    expect(screen.getByText("R$7.900,00")).toBeInTheDocument();
    expect(card()).toHaveAccessibleDescription(
      "If your income stopped today, at your typical R$3.600,00 a month. After taxes.",
    );
  });

  it.each([
    [8.7, 3, "2.9 months"],
    [3600, 3600, "1 month"],
    [100, 3600, "0 months"],
  ])("%d at %d a month is %s", (available, typicalSpending, months) => {
    render(
      <EmergencyFundCard
        fund={{ available, typicalSpending }}
        currency="BRL"
      />,
    );
    expect(screen.getByText(months)).toBeInTheDocument();
  });

  it("has the amount under the months without a goal", () => {
    render(
      <EmergencyFundCard
        fund={{ available: 7200, typicalSpending: 3600 }}
        currency="BRL"
      />,
    );
    expect(screen.getByText("R$7.200,00")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("is about the amount until there's enough history", () => {
    render(
      <EmergencyFundCard
        fund={{ available: 900, goal: 5000 }}
        currency="BRL"
      />,
    );
    expect(screen.getByText("R$900,00")).toBeInTheDocument();
    expect(screen.getByText("of R$5.000,00")).toBeInTheDocument();
    expect(card()).toHaveAccessibleDescription(/With 3 months of expenses/);
  });
});

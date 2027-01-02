import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { CommitmentBars } from "./commitment-bars";

const month = (month: string, total: number) => ({
  month,
  total,
  recurring: total,
  cardBills: 0,
  installments: 0,
});

/** How tall a month's bar is, out of its full height. */
function barHeight(name: string): string | undefined {
  return screen.getByRole("img", { name }).querySelector<HTMLElement>("[style]")
    ?.style.height;
}

describe("CommitmentBars", () => {
  it("fills each month by how much of the typical income it takes", () => {
    render(
      <CommitmentBars
        months={[month("2027-01", 1000), month("2027-02", 500)]}
        typicalIncome={4000}
        currency="BRL"
      />,
    );
    expect(barHeight("January: R$1.000,00")).toBe("25%");
    expect(barHeight("February: R$500,00")).toBe("12.5%");
    expect(
      screen.getByRole("img", { name: "January: R$1.000,00" }),
    ).toHaveAccessibleDescription(/25% of your typical income, R\$4\.000,00/);
  });

  it("stops at full for a month that takes more than that, and says by how much", () => {
    render(
      <CommitmentBars
        months={[month("2027-01", 5000)]}
        typicalIncome={4000}
        currency="BRL"
      />,
    );
    expect(barHeight("January: R$5.000,00")).toBe("100%");
    expect(screen.getByRole("img")).toHaveAccessibleDescription(
      /125% of your typical income/,
    );
  });

  it("compares the months with each other without a typical income", () => {
    render(
      <CommitmentBars
        months={[month("2027-01", 1000), month("2027-02", 500)]}
        currency="BRL"
      />,
    );
    expect(barHeight("January: R$1.000,00")).toBe("100%");
    expect(barHeight("February: R$500,00")).toBe("50%");
    expect(screen.queryByText(/typical income/)).not.toBeInTheDocument();
  });

  it("is empty when there's nothing to pay", () => {
    render(<CommitmentBars months={[month("2027-01", 0)]} currency="BRL" />);
    expect(barHeight("January: R$0,00")).toBe("0%");
  });
});

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Commitments } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { AlreadySpokenFor } from "./already-spoken-for";

const commitments: Commitments = {
  hasExpenses: true,
  months: [
    {
      month: "2027-01",
      total: 3120,
      recurring: 1920,
      cardBills: 960,
      installments: 240,
    },
    {
      month: "2027-02",
      total: 1920,
      recurring: 1920,
      cardBills: 0,
      installments: 0,
    },
  ],
  typicalIncome: 6500,
};

function renderHeadline(changes: Partial<Commitments> = {}) {
  render(
    <AlreadySpokenFor
      commitments={{ ...commitments, ...changes }}
      currency="BRL"
    />,
  );
}

describe("AlreadySpokenFor", () => {
  it("shows what's gone this month, what it's made of and how much of the income it takes", () => {
    renderHeadline();
    const headline = screen
      .getByRole("heading", { name: "ALREADY SPOKEN FOR" })
      .closest<HTMLElement>('[role="group"]');
    expect(headline).not.toBeNull();
    if (!headline) return;
    expect(within(headline).getByText("R$3.120,00")).toBeInTheDocument();
    expect(
      within(headline).getByText("January, 48% of your typical income"),
    ).toBeInTheDocument();
    expect(headline).toHaveAccessibleDescription(/before you buy anything/);

    for (const [kind, amount] of [
      ["RECURRING", "R$1.920,00"],
      ["CARD BILLS", "R$960,00"],
      ["INSTALLMENTS", "R$240,00"],
    ] as const) {
      expect(screen.getByText(kind).parentElement).toHaveTextContent(amount);
    }
  });

  it("only names the month while there's no typical income", () => {
    renderHeadline({ typicalIncome: undefined });
    expect(screen.getByText("January")).toBeInTheDocument();
    expect(screen.queryByText(/typical income/)).not.toBeInTheDocument();
  });

  it("says when something is paid off, and how much that frees", () => {
    renderHeadline({
      release: { month: "2027-04", amount: 240, descriptions: ["Sofa"] },
    });
    const release = screen.getByText("FREE FROM April").closest("dl");
    expect(release).toHaveTextContent("+R$240,00");
    expect(release?.parentElement).toHaveAccessibleDescription(
      "Sofa is paid off in March.",
    );
  });

  it.each([
    [
      ["Sofa", "Phone", "Bed"],
      "Sofa, Phone, and Bed are paid off in December.",
    ],
    [
      ["Sofa", "Phone", "Bed", "Bike"],
      "Sofa, Phone, and 2 more are paid off in December.",
    ],
  ])("names a few of the purchases that end together", (descriptions, hint) => {
    renderHeadline({
      release: { month: "2028-01", amount: 900, descriptions },
    });
    expect(
      screen.getByText("FREE FROM January").closest("dl")?.parentElement,
    ).toHaveAccessibleDescription(hint);
  });

  it("has no such line when nothing is being paid off", () => {
    renderHeadline();
    expect(screen.queryByText(/FREE FROM/)).not.toBeInTheDocument();
  });
});

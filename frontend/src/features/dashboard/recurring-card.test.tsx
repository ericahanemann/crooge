import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { RecurringCard } from "./recurring-card";

const expenses = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `r${i}`,
    description: `Expense ${i}`,
    yearlyCost: 0.1,
  }));

describe("RecurringCard", () => {
  it("adds them all up, to the cent", () => {
    render(<RecurringCard recurring={expenses(3)} currency="BRL" />);
    expect(screen.getByText("R$0,30")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows when the next one is for what's paid once a year", () => {
    render(
      <RecurringCard
        recurring={[
          {
            id: "insurance",
            description: "Car insurance",
            yearlyCost: 1340,
            nextDate: "2027-02-10",
          },
        ]}
        currency="BRL"
      />,
    );
    const row = screen.getByRole("group", { name: "Car insurance" });
    expect(row).toHaveTextContent("Feb 10");
    expect(row).toHaveAccessibleDescription("Once a year. Next on Feb 10.");
  });

  it("starts with the five biggest, and shows the others on request", async () => {
    render(<RecurringCard recurring={expenses(7)} currency="BRL" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(5);

    await userEvent.click(
      screen.getByRole("button", { name: "SHOW ALL (7)", expanded: false }),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(7);

    await userEvent.click(
      screen.getByRole("button", { name: "SHOW LESS", expanded: true }),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });
});

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { BestCardCard } from "./best-card-card";

const option = (name: string, daysToPay: number) => ({
  id: name,
  name,
  dueDate: "2027-02-20",
  daysToPay,
});

describe("BestCardCard", () => {
  it("names the card with the most days to pay, and up to three others", () => {
    render(
      <BestCardCard
        bestCard={{
          cards: [
            option("Itaú", 37),
            option("Nubank", 13),
            option("Inter", 9),
            option("C6", 4),
            option("XP", 1),
          ],
          next: { name: "Nubank", from: "2027-01-20", daysToPay: 38 },
        }}
      />,
    );
    expect(screen.getByText("Itaú")).toBeInTheDocument();
    expect(screen.getByText("37 days to pay")).toBeInTheDocument();
    expect(
      screen.getAllByRole("listitem").map((item) => item.textContent),
    ).toEqual(["Nubank13 days", "Inter9 days", "C64 days"]);
    expect(
      screen.getByRole("group", { name: "BEST CARD TODAY" }),
    ).toHaveAccessibleDescription(
      "Buy today, pay on Feb 20. From Jan 20, Nubank gives you 38 days.",
    );
  });

  it("says to wait when the only card's bill is about to close", () => {
    render(
      <BestCardCard
        bestCard={{
          cards: [{ ...option("Inter", 10), dueDate: "2027-01-24" }],
          next: { name: "Inter", from: "2027-01-17", daysToPay: 38 },
        }}
      />,
    );
    expect(screen.getByText("Wait until Jan 17")).toBeInTheDocument();
    expect(screen.getByText("Inter, a month more to pay")).toBeInTheDocument();
    expect(screen.getByRole("group")).toHaveAccessibleDescription(
      "Buy today, pay on Jan 24. From Jan 17, you get 38 days.",
    );
  });
});

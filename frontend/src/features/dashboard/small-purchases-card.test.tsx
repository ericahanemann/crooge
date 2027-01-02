import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { SmallPurchasesCard } from "./small-purchases-card";

describe("SmallPurchasesCard", () => {
  it("adds them up, and explains what counts as small", () => {
    render(
      <SmallPurchasesCard
        smallPurchases={{ count: 23, total: 602.7, limit: 40, usual: 246 }}
        currency="BRL"
      />,
    );
    expect(screen.getByText("R$602,70")).toBeInTheDocument();
    expect(screen.getByText("23 purchases")).toBeInTheDocument();
    expect(screen.getByRole("group")).toHaveAccessibleDescription(
      "Each under R$40,00, only your part. By this day, it's usually R$246,00.",
    );
  });
});

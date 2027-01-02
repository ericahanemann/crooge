import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { MonthYieldCard } from "./month-yield-card";

describe("MonthYieldCard", () => {
  it("names the expenses it pays for", () => {
    render(
      <MonthYieldCard
        monthYield={{ amount: 76.13, covers: ["Music", "Cloud"] }}
        currency="BRL"
      />,
    );
    expect(screen.getByText("R$76,13")).toBeInTheDocument();
    expect(screen.getByText("Covers Music and Cloud")).toBeInTheDocument();
  });

  it("is only the amount when it doesn't pay for any", () => {
    render(
      <MonthYieldCard monthYield={{ amount: 2, covers: [] }} currency="BRL" />,
    );
    expect(screen.getByText("R$2,00")).toBeInTheDocument();
    expect(screen.queryByText(/Covers/)).not.toBeInTheDocument();
  });
});

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Category } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { OffUsualCard } from "./off-usual-card";

const category = (id: string, label: string): Category => ({
  id,
  kind: "expense",
  label,
  icon: "tag",
  isFallback: false,
  isSystem: false,
});

describe("OffUsualCard", () => {
  it("says how much more or less than usual each category has", () => {
    render(
      <OffUsualCard
        offUsual={[
          { category: "shopping", amount: 620, usual: 310 },
          { category: "fuel", amount: 0, usual: 160 },
        ]}
        categories={[
          category("fuel", "Fuel"),
          category("shopping", "Shopping"),
        ]}
        currency="BRL"
      />,
    );
    const shopping = screen.getByRole("group", { name: "Shopping" });
    expect(shopping).toHaveTextContent("+R$310,00");
    expect(shopping).toHaveAccessibleDescription("R$620,00, usually R$310,00");
    const fuel = screen.getByRole("group", { name: "Fuel" });
    expect(fuel).toHaveTextContent("-R$160,00");
    expect(fuel).toHaveAccessibleDescription("R$0,00, usually R$160,00");
  });
});

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../tests/setup/test-utils";
import { BigAmount } from "./big-amount";

/** The em the amount is expected to take: its card's width is divided by it. */
function widthInEm(text: string): number {
  const size = screen.getByText(text).style.fontSize;
  return Number(/100cqi ?\/ ?([\d.]+)\)$/.exec(size)?.[1]);
}

describe("BigAmount", () => {
  it("never grows past the usual size", () => {
    render(<BigAmount amount="R$0,00" />);
    expect(screen.getByText("R$0,00").style.fontSize).toMatch(/^min\(3rem,/);
  });

  // jsdom has no layout, so this checks what the browser is given to work
  // with.
  it("gets smaller as the amount gets longer", () => {
    render(
      <>
        <BigAmount amount="R$581,30" />
        <BigAmount amount="R$1.375.650,04" />
      </>,
    );
    expect(widthInEm("R$1.375.650,04")).toBeGreaterThan(widthInEm("R$581,30"));
  });

  it("leaves room for the button beside it", () => {
    render(
      <BigAmount amount="R$1.375.650,04">
        <button type="button">Update value</button>
      </BigAmount>,
    );
    expect(screen.getByText("R$1.375.650,04").style.fontSize).toContain(
      "2.5rem",
    );
    expect(screen.getByRole("button")).toBeInTheDocument();
  });
});

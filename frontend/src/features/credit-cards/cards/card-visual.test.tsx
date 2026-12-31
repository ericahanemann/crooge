import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../../tests/setup/test-utils";
import { CardVisual } from "./card-visual";

describe("CardVisual", () => {
  it("keeps a long name on one line, with all of it in the tooltip", () => {
    const name = "Cartão Black Ilimitado da Família Vasconcellos";
    render(<CardVisual name={name} brand="elo" />);

    const label = screen.getByText(name);
    expect(label).toHaveClass("truncate");
    expect(label).toHaveAttribute("title", name);
  });
});

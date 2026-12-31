import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { render } from "../../../../tests/setup/test-utils";
import { NoCards } from "./no-cards";

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/features/credit-cards/actions", () => ({
  createCreditCardAction: vi.fn(),
  updateCreditCardAction: vi.fn(),
}));

describe("NoCards", () => {
  it("says there are no cards and opens the form to add one", async () => {
    const user = userEvent.setup();
    render(<NoCards />);

    expect(screen.getByText("NO CARDS YET")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "+ ADD NEW CARD" }));

    expect(
      screen.getByRole("dialog", { name: "ADD CREDIT CARD" }),
    ).toBeInTheDocument();
  });
});

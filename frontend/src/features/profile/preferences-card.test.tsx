import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api-error";
import type { AuthUser } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { PreferencesCard } from "./preferences-card";

const user: AuthUser = {
  id: "user-1",
  name: "Erica",
  email: "erica@example.com",
  locale: "en",
  theme: "dark",
  colorTheme: "pink",
  currency: "BRL",
  savingsRate: 10,
  avatarUrl: null,
  hasPassword: true,
  hasGoogleAccount: false,
  pendingFriendRequests: 0,
  pendingSharedExpenses: 0,
};

const updateProfile = vi.hoisted(() => vi.fn());

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user, updateProfile }),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => "/profile",
}));

describe("PreferencesCard", () => {
  // Select triggers are `role="combobox"`, which doesn't take its name from
  // its text, so without an explicit label a screen reader announced three
  // unnamed buttons (and Lighthouse flagged them).
  it("names every dropdown after its visible label", () => {
    render(<PreferencesCard />);

    expect(
      screen.getByRole("combobox", { name: "LANGUAGE" }),
    ).toHaveTextContent("English");
    expect(
      screen.getByRole("combobox", { name: "ACCENT COLOR" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "CURRENCY" }),
    ).toHaveTextContent("BRL — R$");
  });

  it("labels the savings goal input and describes it with its hint", () => {
    render(<PreferencesCard />);

    const input = screen.getByRole("spinbutton", { name: "SAVINGS GOAL (%)" });
    expect(input).toHaveValue(10);
    expect(input).toHaveAccessibleDescription(
      /Percent of income to set aside before spending/,
    );
  });

  it("groups the theme buttons under the THEME label", () => {
    render(<PreferencesCard />);

    const group = screen.getByRole("group", { name: "THEME" });
    expect(group).toContainElement(
      screen.getByRole("button", { name: "DARK" }),
    );
  });

  it("explains why the currency can't change while there are unpaid shared expenses", async () => {
    updateProfile.mockRejectedValue(new ApiError(409, "conflict"));
    render(<PreferencesCard />);

    await userEvent.click(screen.getByRole("combobox", { name: "CURRENCY" }));
    await userEvent.click(
      await screen.findByRole("option", { name: "USD — $" }),
    );

    expect(updateProfile).toHaveBeenCalledWith({ currency: "USD" });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /unpaid shared expenses/,
    );
  });
});

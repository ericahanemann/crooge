import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import ptMessages from "@/i18n/messages/pt-BR.json" with { type: "json" };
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
  pendingEnvelopeInvites: 0,
};

const updateProfile = vi.hoisted(() => vi.fn());
const replace = vi.hoisted(() => vi.fn());

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user, updateProfile }),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ replace }),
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

  it("shows the accent color by its translated name", () => {
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptMessages}>
        <PreferencesCard />
      </NextIntlClientProvider>,
    );
    expect(
      screen.getByRole("combobox", { name: "COR DE DESTAQUE" }),
    ).toHaveTextContent("ROSA");
  });

  it("groups the theme buttons under the THEME label", () => {
    render(<PreferencesCard />);

    const group = screen.getByRole("group", { name: "THEME" });
    expect(group).toContainElement(
      screen.getByRole("button", { name: "DARK" }),
    );
  });

  it("says a preference wasn't saved and puts the page back as it was", async () => {
    const user = userEvent.setup();
    updateProfile.mockRejectedValue(new Error("offline"));
    document.documentElement.classList.add("dark");
    render(<PreferencesCard />);

    await user.click(screen.getByRole("button", { name: "LIGHT" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Something went wrong. Please try again.",
    );
    expect(document.documentElement).toHaveClass("dark");
  });

  it("only switches the language once it's saved, or the error would be lost with the page", async () => {
    const user = userEvent.setup();
    updateProfile.mockRejectedValueOnce(new Error("offline"));
    updateProfile.mockResolvedValue(undefined);
    render(<PreferencesCard />);
    const pickPortuguese = async () => {
      await user.click(screen.getByRole("combobox", { name: "LANGUAGE" }));
      await user.click(
        await screen.findByRole("option", { name: "Português (BR)" }),
      );
    };

    await pickPortuguese();
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();

    await pickPortuguese();
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith("/profile", { locale: "pt-BR" }),
    );
  });

  it("clears the error once the next change is saved", async () => {
    const user = userEvent.setup();
    updateProfile.mockRejectedValueOnce(new Error("offline"));
    updateProfile.mockResolvedValue(undefined);
    render(<PreferencesCard />);
    const goal = screen.getByRole("spinbutton", { name: "SAVINGS GOAL (%)" });

    await user.clear(goal);
    await user.type(goal, "20");
    await user.tab();
    expect(await screen.findByRole("alert")).toBeInTheDocument();

    await user.clear(goal);
    await user.type(goal, "25");
    await user.tab();
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
  });

  it.each([
    ["open_shared_expenses", /unpaid shared expenses/],
    ["cdi_envelopes", /while an envelope follows the CDI/],
    ["shared_envelopes", /while you share an envelope/],
    ["something_new", /Something went wrong/],
  ])("explains why the currency can't change (%s)", async (code, reason) => {
    updateProfile.mockRejectedValue(
      new ApiError(409, "conflict", undefined, code),
    );
    render(<PreferencesCard />);

    await userEvent.click(screen.getByRole("combobox", { name: "CURRENCY" }));
    await userEvent.click(
      await screen.findByRole("option", { name: "USD — $" }),
    );

    expect(updateProfile).toHaveBeenCalledWith({ currency: "USD" });
    expect(await screen.findByRole("alert")).toHaveTextContent(reason);
  });
});

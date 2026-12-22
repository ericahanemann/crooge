import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { ThemeToggle } from "./theme-toggle";

const mockUpdateProfile = vi.fn();

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ updateProfile: mockUpdateProfile }),
}));

describe("ThemeToggle", () => {
  beforeEach(() => {
    document.documentElement.classList.remove("dark");
    mockUpdateProfile.mockReset();
    mockUpdateProfile.mockResolvedValue(undefined);
  });

  it("persists the new theme through useAuth's updateProfile, not a raw server action, so AuthContext.user stays in sync", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(
      await screen.findByRole("button", { name: /toggle theme/i }),
    );

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("flips from whatever theme the page is in at click time, even if something else changed it after mount", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    // e.g. `PreferencesCard` switching to dark while the header toggle is mounted
    document.documentElement.classList.add("dark");
    await user.click(screen.getByRole("button", { name: /toggle theme/i }));

    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(mockUpdateProfile).toHaveBeenCalledWith({ theme: "light" });
  });
});

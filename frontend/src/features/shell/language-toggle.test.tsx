import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { LanguageToggle } from "./language-toggle";

const mockUpdateProfile = vi.fn();
const mockReplace = vi.fn();

const session = { status: "authenticated" };

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ ...session, updateProfile: mockUpdateProfile }),
}));

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => "/profile",
  useRouter: () => ({ replace: mockReplace }),
}));

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "en",
}));

describe("LanguageToggle", () => {
  beforeEach(() => {
    mockUpdateProfile.mockReset();
    mockUpdateProfile.mockResolvedValue(undefined);
    mockReplace.mockReset();
    session.status = "authenticated";
  });

  async function pickPortuguese() {
    const user = userEvent.setup();
    render(<LanguageToggle />);
    await user.click(screen.getByRole("button", { name: "Change language" }));
    await user.click(await screen.findByRole("menuitem", { name: "PT" }));
  }

  it("saves the new locale through useAuth's updateProfile, so AuthContext.user stays in sync, and only then switches", async () => {
    let finishSaving = () => {};
    mockUpdateProfile.mockReturnValue(
      new Promise<void>((resolve) => {
        finishSaving = resolve;
      }),
    );
    await pickPortuguese();

    expect(mockUpdateProfile).toHaveBeenCalledWith({ locale: "pt-BR" });
    expect(mockReplace).not.toHaveBeenCalled();

    finishSaving();
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/profile", {
        locale: "pt-BR",
      }),
    );
  });

  it("stays in the current language and says so when it can't be saved", async () => {
    mockUpdateProfile.mockRejectedValue(new Error("offline"));
    await pickPortuguese();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't save your language. Try again.",
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("just switches for a visitor who isn't signed in", async () => {
    session.status = "unauthenticated";
    await pickPortuguese();

    expect(mockReplace).toHaveBeenCalledWith("/profile", { locale: "pt-BR" });
    expect(mockUpdateProfile).not.toHaveBeenCalled();
  });
});

import { screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import ptMessages from "@/i18n/messages/pt-BR.json" with { type: "json" };
import { render } from "../../../tests/setup/test-utils";
import { AuthGate } from "./auth-gate";

const mockReplace = vi.fn();

vi.mock("./auth-provider", () => ({
  useAuth: () => ({ status: "authenticated", user: null }),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: mockReplace }),
}));

describe("AuthGate", () => {
  it("shows the loading text in the page's language while it redirects", () => {
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptMessages}>
        <AuthGate mode="guest">
          <p>Sign-in form</p>
        </AuthGate>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText("CARREGANDO...")).toBeInTheDocument();
    expect(screen.queryByText("Sign-in form")).not.toBeInTheDocument();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});

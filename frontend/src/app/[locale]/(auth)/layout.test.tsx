import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { render } from "../../../../tests/setup/test-utils";
import AuthLayout from "./layout";

vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ status: "unauthenticated", user: null }),
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe("AuthLayout", () => {
  it("puts the page in a single main landmark", () => {
    render(
      <AuthLayout>
        <form aria-label="Sign in" />
      </AuthLayout>,
    );

    const main = screen.getByRole("main");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(main).toContainElement(
      screen.getByRole("form", { name: "Sign in" }),
    );
  });
});

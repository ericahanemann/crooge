import { act } from "@testing-library/react";
import { Suspense } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@/lib/types";
import { render, screen } from "../../../tests/setup/test-utils";
import { AuthProvider, useAuth } from "./auth-provider";

vi.mock("./actions");

const user = { name: "Erica", pendingSharedExpenses: 2 } as AuthUser;

function Probe() {
  const { status, user } = useAuth();
  return (
    <p>
      {status}: {user?.pendingSharedExpenses}
    </p>
  );
}

function tree(serverUser: AuthUser | null) {
  return (
    <Suspense>
      <AuthProvider initialUser={Promise.resolve(serverUser)}>
        <Probe />
      </AuthProvider>
    </Suspense>
  );
}

describe("AuthProvider", () => {
  // `router.refresh()` re-renders the layout with a new `/me` promise. The
  // provider used to keep the first one, so the menu badge stayed wrong for
  // up to ten minutes after the user acted on what it was counting.
  it("takes in the user of a refreshed page", async () => {
    const view = await act(async () => render(tree(user)));
    expect(screen.getByText("authenticated: 2")).toBeInTheDocument();

    await act(async () =>
      view.rerender(tree({ ...user, pendingSharedExpenses: 1 })),
    );
    expect(screen.getByText("authenticated: 1")).toBeInTheDocument();
  });

  it("doesn't sign out when a refresh couldn't load the user", async () => {
    const view = await act(async () => render(tree(user)));
    await act(async () => view.rerender(tree(null)));
    expect(screen.getByText("authenticated: 2")).toBeInTheDocument();
  });
});

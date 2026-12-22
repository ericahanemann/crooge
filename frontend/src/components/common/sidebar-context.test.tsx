import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { readCookie } from "@/lib/utils";
import { render } from "../../../tests/setup/test-utils";
import { SidebarProvider } from "./sidebar-context";
import { SidebarToggle } from "./sidebar-toggle";

describe("SidebarProvider", () => {
  afterEach(() => {
    // biome-ignore lint/suspicious/noDocumentCookie: clearing the test's cookie
    document.cookie = "sidebar-collapsed=;path=/;max-age=0";
  });

  it("starts in the collapsed state the server read from the cookie, on the first render", () => {
    render(
      <SidebarProvider defaultCollapsed>
        <SidebarToggle />
      </SidebarProvider>,
    );

    expect(screen.getByRole("button", { name: /expand/i })).toBeInTheDocument();
  });

  it("persists a toggle to the cookie the server reads on the next load", async () => {
    const user = userEvent.setup();
    render(
      <SidebarProvider>
        <SidebarToggle />
      </SidebarProvider>,
    );

    await user.click(screen.getByRole("button", { name: /collapse/i }));
    expect(readCookie("sidebar-collapsed")).toBe("true");

    await user.click(screen.getByRole("button", { name: /expand/i }));
    expect(readCookie("sidebar-collapsed")).toBe("false");
  });
});

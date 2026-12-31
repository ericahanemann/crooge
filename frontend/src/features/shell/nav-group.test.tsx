import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { NavGroup } from "./nav-group";

let pathname = "/monthly";

vi.mock("@/i18n/navigation", () => ({
  usePathname: () => pathname,
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("./sidebar-context", () => ({
  useSidebar: () => ({ collapsed: false }),
}));

const group = (
  <NavGroup
    icon={null}
    label="CREDIT CARDS"
    links={[
      { href: "/credit-cards/current-bill", label: "CURRENT BILL" },
      { href: "/credit-cards/bills-summary", label: "BILLS SUMMARY" },
    ]}
  />
);
const toggle = () => screen.getByRole("button", { name: "CREDIT CARDS" });

describe("NavGroup", () => {
  beforeEach(() => {
    pathname = "/monthly";
  });

  it("starts open on one of its pages and closed anywhere else", () => {
    const { unmount } = render(group);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    unmount();

    pathname = "/credit-cards/bills-summary";
    render(group);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("opens on getting to one of its pages, and closes on leaving them", () => {
    const { rerender } = render(group);

    pathname = "/credit-cards/current-bill";
    rerender(<NavGroup {...group.props} />);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");

    pathname = "/monthly";
    rerender(<NavGroup {...group.props} />);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("can still be closed on its own pages", async () => {
    pathname = "/credit-cards/current-bill";
    render(group);

    await userEvent.setup().click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });
});

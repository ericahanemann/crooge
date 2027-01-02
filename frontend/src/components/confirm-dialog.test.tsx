import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { render } from "../../tests/setup/test-utils";
import { ConfirmDialog } from "./confirm-dialog";

describe("ConfirmDialog", () => {
  it("keeps the two buttons at opposite ends, cancel first", () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={vi.fn()}
        title="DELETE"
        description="Sure?"
        confirmLabel="DELETE"
        cancelLabel="CANCEL"
        onConfirm={vi.fn()}
      />,
    );

    const cancel = screen.getByRole("button", { name: "CANCEL" });
    expect(cancel.parentElement).toHaveClass("justify-between");
    expect(cancel.nextElementSibling).toBe(
      screen.getByRole("button", { name: "DELETE" }),
    );
  });

  it("is only red for something destructive", () => {
    const props = {
      open: true,
      onOpenChange: vi.fn(),
      title: "CHANGE",
      description: "Sure?",
      confirmLabel: "CHANGE",
      cancelLabel: "CANCEL",
      onConfirm: vi.fn(),
    };
    const confirm = () => screen.getByRole("button", { name: "CHANGE" });
    const { rerender } = render(<ConfirmDialog {...props} />);
    expect(confirm().className).toMatch(/destructive/);

    rerender(<ConfirmDialog {...props} destructive={false} />);
    expect(confirm().className).not.toMatch(/bg-destructive/);
  });
});

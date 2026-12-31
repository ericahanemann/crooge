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
});

import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "../../tests/setup/test-utils";
import { useLazyDialog } from "./use-lazy-dialog";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function Greeting({ open, onOpenChange }: Props) {
  if (!open) return null;
  return (
    <button type="button" onClick={() => onOpenChange(false)}>
      Close
    </button>
  );
}

function Page({
  load,
  whenIdle,
}: {
  load: () => Promise<typeof Greeting>;
  whenIdle?: boolean;
}) {
  const { Dialog, dialogProps, show, preload } = useLazyDialog(load, {
    whenIdle,
  });
  return (
    <>
      <button type="button" onClick={show} onPointerEnter={preload}>
        Open
      </button>
      {Dialog && <Dialog {...dialogProps} />}
    </>
  );
}

const click = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));

describe("useLazyDialog", () => {
  it("loads nothing until there's interest, then opens and closes like any dialog", async () => {
    const load = vi.fn(async () => Greeting);
    render(<Page load={load} />);
    expect(load).not.toHaveBeenCalled();

    await userEvent.hover(screen.getByRole("button", { name: "Open" }));
    expect(load).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    await click("Open");
    await click("Close");
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    await click("Open");
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  });

  it("downloads a main action's dialog by itself, without opening it", async () => {
    const load = vi.fn(async () => Greeting);
    render(<Page load={load} whenIdle />);

    // jsdom has no requestIdleCallback, like Safari.
    await waitFor(() => expect(load).toHaveBeenCalled(), { timeout: 3000 });
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });

  it("leaves the page alone when the download fails, and can be tried again", async () => {
    const load = vi.fn<() => Promise<typeof Greeting>>();
    load.mockRejectedValue(new Error("no connection"));
    render(<Page load={load} />);

    await click("Open");
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();

    load.mockResolvedValue(Greeting);
    await click("Open");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument(),
    );
  });
});

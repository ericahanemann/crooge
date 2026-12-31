import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { sendFriendRequestAction } from "./actions";
import { AddFriendDialog } from "./add-friend-dialog";

const refresh = vi.fn();
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("./actions", () => ({ sendFriendRequestAction: vi.fn() }));

function Harness() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <AddFriendDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

async function openAndSend() {
  const user = userEvent.setup();
  render(<Harness />);
  await user.click(screen.getByRole("button", { name: "Open" }));
  await user.type(screen.getByLabelText("EMAIL"), "ana@example.com");
  await user.click(screen.getByRole("button", { name: "SEND REQUEST" }));
  return user;
}

describe("AddFriendDialog", () => {
  beforeEach(() => {
    refresh.mockReset();
    vi.mocked(sendFriendRequestAction).mockReset();
  });

  it("sends the request, refreshes the page and closes, empty for the next one", async () => {
    vi.mocked(sendFriendRequestAction).mockResolvedValue({
      ok: true,
    } as never);
    const user = await openAndSend();

    expect(sendFriendRequestAction).toHaveBeenCalledWith("ana@example.com");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(refresh).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByLabelText("EMAIL")).toHaveValue("");
  });

  it.each([
    [
      "nobody has that email",
      () =>
        Promise.resolve({
          ok: false as const,
          code: "not_found" as const,
          message: "",
        }),
      "No account found with this email.",
      true,
    ],
    [
      "there's no connection",
      () => Promise.reject(new Error("offline")),
      "Something went wrong. Please try again.",
      // Nothing wrong with what was typed.
      false,
    ],
  ])(
    "keeps the email and says why when %s",
    async (_, failure, message, isAboutTheEmail) => {
      vi.mocked(sendFriendRequestAction).mockImplementation(failure);
      await openAndSend();

      expect(await screen.findByText(message)).toBeInTheDocument();
      const email = screen.getByLabelText("EMAIL");
      expect(email).toHaveValue("ana@example.com");
      if (isAboutTheEmail) {
        expect(email).toBeInvalid();
        expect(email).toHaveAccessibleDescription(message);
      } else {
        expect(email).toBeValid();
      }
      expect(refresh).not.toHaveBeenCalled();
    },
  );
});

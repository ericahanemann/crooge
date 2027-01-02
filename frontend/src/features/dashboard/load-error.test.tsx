import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { LoadError } from "./load-error";

const mockRefresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));

it("says what happened, and loads the page's data again", async () => {
  render(<LoadError />);
  expect(screen.getByRole("alert")).toHaveTextContent(
    "COULDN'T LOAD YOUR DASHBOARD",
  );
  await userEvent.click(screen.getByRole("button", { name: "TRY AGAIN" }));
  expect(mockRefresh).toHaveBeenCalledOnce();
});

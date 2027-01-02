import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EnvelopeDetail, EnvelopeEntry } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import * as actions from "./actions";
import { EntriesCard } from "./entries-card";

const router = { refresh: vi.fn(), replace: vi.fn() };

vi.mock("@/i18n/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
vi.mock("./actions");

const entries: EnvelopeEntry[] = [
  { id: "adj", kind: "adjustment", amount: 6, date: "2026-03-03" },
  { id: "out", kind: "withdrawal", amount: -40, date: "2026-03-02" },
  { id: "in", kind: "starting", amount: 100, date: "2026-03-01" },
];

function renderCard(overrides: Partial<EnvelopeDetail> = {}) {
  render(
    <EntriesCard
      envelope={{
        id: "env-1",
        name: "Trip",
        total: 66,
        deposited: 100,
        withdrawn: 40,
        yielded: 6,
        available: 66,
        taxed: 0,
        archived: false,
        emergency: false,
        entries: { items: entries, total: entries.length },
        withdrawable: [],
        ...overrides,
      }}
    />,
  );
  return userEvent.setup();
}

const row = (text: string) => {
  const item = screen.getByText(text).closest("li");
  if (!item) throw new Error(`no row with ${text}`);
  return within(item);
};

describe("EntriesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(actions.updateEntryAction).mockResolvedValue({ ok: true });
    vi.mocked(actions.deleteEntryAction).mockResolvedValue({ ok: true });
  });

  it("edits a withdrawal as a positive amount", async () => {
    const user = renderCard();

    expect(row("TAKEN OUT").getByText("-R$40,00")).toBeInTheDocument();
    await user.click(
      row("TAKEN OUT").getByRole("button", { name: /^Edit TAKEN OUT Mar 2/ }),
    );
    await screen.findByRole("dialog");
    const amount = screen.getByLabelText("AMOUNT");
    expect(amount).toHaveValue("40.00");
    await user.clear(amount);
    await user.type(amount, "45");
    await user.click(screen.getByRole("button", { name: "SAVE" }));

    expect(actions.updateEntryAction).toHaveBeenCalledWith("env-1", "out", {
      amount: 45,
      date: "2026-03-02",
    });
  });

  it("lets an adjustment be deleted but not edited, and says no month changes", async () => {
    const user = renderCard();

    const adjustment = row("ADJUSTMENT");
    expect(
      adjustment.queryByRole("button", { name: /^Edit/ }),
    ).not.toBeInTheDocument();
    await user.click(adjustment.getByRole("button", { name: /^Delete/ }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("Your months don't change");
    await user.click(within(dialog).getByRole("button", { name: "DELETE" }));

    expect(actions.deleteEntryAction).toHaveBeenCalledWith("env-1", "adj");
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
  });

  it("shows the yield by month and the taxes, which can't be changed", () => {
    const items: EnvelopeEntry[] = [
      { id: "tax-out", kind: "tax", amount: -2.5, date: "2026-03-02" },
      { id: "yield-2026-02", kind: "yield", amount: 9.4, date: "2026-02-27" },
    ];
    renderCard({ entries: { items, total: 2 } });

    expect(row("YIELD").getByText("February 2026")).toBeInTheDocument();
    expect(row("ESTIMATED TAX").getByText("-R$2,50")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows what others did with their name, and nothing to change", () => {
    const person = { id: "bia", name: "Bia", avatarUrl: null };
    const date = "2026-03-02";
    const items: EnvelopeEntry[] = [
      { id: "a", kind: "left", amount: 0, date, person: null },
      { id: "b", kind: "deposit", amount: 20, date, person },
      { id: "c", kind: "joined", amount: 0, date, person },
    ];
    renderCard({ entries: { items, total: 3 } });

    expect(row("SAVED").getByText("Bia")).toBeInTheDocument();
    expect(row("SAVED").getByText("+R$20,00")).toBeInTheDocument();
    expect(row("JOINED").getByText("Bia")).toBeInTheDocument();
    expect(row("JOINED").queryByText(/R\$/)).not.toBeInTheDocument();
    expect(
      row("LEFT").getByText("Someone who deleted their account"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("is read-only when archived", () => {
    renderCard({ archived: true });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("asks for more entries when there are more", async () => {
    const user = renderCard({ entries: { items: entries, total: 30 } });

    await user.click(screen.getByRole("button", { name: "LOAD MORE" }));

    expect(router.replace).toHaveBeenCalledWith(
      { pathname: "/savings", query: { envelope: "env-1", entries: 23 } },
      { scroll: false },
    );
  });
});

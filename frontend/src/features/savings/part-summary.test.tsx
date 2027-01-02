import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { EnvelopeDetail } from "@/lib/types";
import { render } from "../../../tests/setup/test-utils";
import { PartSummary } from "./part-summary";

vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/features/auth/auth-provider", () => ({
  useAuth: () => ({ user: { currency: "BRL" } }),
}));
vi.mock("./actions");

const envelope: EnvelopeDetail = {
  id: "env-1",
  name: "Trip",
  total: 110,
  deposited: 100,
  withdrawn: 0,
  yielded: 10,
  available: 107,
  taxed: 0,
  archived: false,
  emergency: false,
  entries: { items: [], total: 0 },
  withdrawable: [{ net: 107, tax: 3 }],
  yield: { cdiPercent: 110, investment: "cdb", annualPercent: 13.65 },
};

describe("PartSummary", () => {
  it("says what the envelope itself yields in a year, not the CDI", () => {
    render(<PartSummary envelope={envelope} currency="BRL" />);

    expect(screen.getByText("110% of CDI · 15.11% a year")).toBeInTheDocument();
    expect(screen.getByText("AVAILABLE")).toBeInTheDocument();
  });

  it("leaves the yearly rate out when the CDI couldn't be loaded", () => {
    render(
      <PartSummary
        envelope={{
          ...envelope,
          yield: { cdiPercent: 110, investment: "cdb" },
        }}
        currency="BRL"
      />,
    );

    expect(screen.getByText("110% of CDI")).toBeInTheDocument();
  });
});

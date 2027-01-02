import { beforeEach, describe, expect, it, vi } from "vitest";
import { getCategories } from "@/features/categories/queries";
import { backendFetchJson } from "@/server/backend-fetch";
import { getCommitments, getInsights } from "./queries";

// Without the factories, Vitest loads the real ones to copy their shape, and
// with them next-intl's navigation, which it can't resolve.
vi.mock("@/server/backend-fetch", () => ({ backendFetchJson: vi.fn() }));
vi.mock("@/features/categories/queries", () => ({ getCategories: vi.fn() }));

const redirect = new Error("NEXT_REDIRECT");
vi.mock("next/navigation", () => ({
  unstable_rethrow: (error: unknown) => {
    if (error === redirect) throw error;
  },
}));

const logged = vi.spyOn(console, "error");

describe("the dashboard's queries", () => {
  beforeEach(() => {
    logged.mockReset();
    vi.mocked(getCategories).mockResolvedValue([]);
  });

  it("brings the insights with the categories they're about", async () => {
    vi.mocked(backendFetchJson).mockResolvedValue({
      offUsual: [],
      recurring: [],
    });
    await expect(getInsights()).resolves.toEqual({
      offUsual: [],
      recurring: [],
      categories: [],
    });
  });

  it("is null when the backend fails, and logs why", async () => {
    const error = new Error("boom");
    vi.mocked(backendFetchJson).mockRejectedValue(error);
    await expect(getCommitments()).resolves.toBeNull();
    await expect(getInsights()).resolves.toBeNull();
    expect(logged).toHaveBeenCalledTimes(2);
    expect(logged).toHaveBeenCalledWith(expect.any(String), error);
  });

  it("still sends someone without a session to sign in", async () => {
    vi.mocked(backendFetchJson).mockRejectedValue(redirect);
    await expect(getCommitments()).rejects.toBe(redirect);
    await expect(getInsights()).rejects.toBe(redirect);
    expect(logged).not.toHaveBeenCalled();
  });
});

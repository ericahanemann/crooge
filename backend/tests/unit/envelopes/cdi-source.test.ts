import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CdiUnavailableError,
  fetchCdiRates,
} from "../../../src/modules/envelopes/cdi-source.ts";

function answer(status: number, body: unknown) {
  const fetchMock = vi.fn(async (_url: string) =>
    Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("fetchCdiRates", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("asks and answers in ISO dates, while the API speaks Brazilian ones", async () => {
    const fetchMock = answer(200, [{ data: "24/12/2026", valor: "0.050788" }]);

    expect(await fetchCdiRates("2026-12-24", "2026-12-27")).toEqual([
      { date: "2026-12-24", rate: 0.050788 },
    ]);
    const url = new URL(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(url.pathname).toContain("bcdata.sgs.12");
    expect(url.searchParams.get("dataInicial")).toBe("24/12/2026");
    expect(url.searchParams.get("dataFinal")).toBe("27/12/2026");
  });

  it("takes a 404 as nothing published yet, like the API means it", async () => {
    answer(404, { erro: { detail: "Value(s) not found" } });
    expect(await fetchCdiRates("2026-12-25", "2026-12-27")).toEqual([]);
  });

  it("asks for one more day when the API's cache is stuck on having nothing new", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(
        Response.json([
          { data: "23/12/2026", valor: "0.05" },
          { data: "24/12/2026", valor: "0.06" },
        ]),
      );
    vi.stubGlobal("fetch", fetchMock);

    expect(await fetchCdiRates("2026-12-24", "2026-12-27")).toEqual([
      { date: "2026-12-24", rate: 0.06 },
    ]);
    const second = new URL(fetchMock.mock.calls[1]?.[0]);
    expect(second.searchParams.get("dataInicial")).toBe("23/12/2026");
  });

  it.each([
    ["a 403", 403, "Forbidden", true],
    [
      "the firewall's page with a 200",
      200,
      "<html><head><title>Request Rejected</title></head></html>",
      true,
    ],
    ["a server error", 500, "oops", false],
  ])(
    "tells a block apart from any other failure: %s",
    async (_case, status, body, blocked) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response(body, { status })),
      );

      const error = await fetchCdiRates("2026-12-24", "2026-12-27").catch(
        (e) => e,
      );

      expect(error).toBeInstanceOf(CdiUnavailableError);
      expect(error.blocked).toBe(blocked);
    },
  );

  it.each([
    ["an error", 500, {}],
    ["another shape", 200, { erro: "?" }],
    [
      "a rate that can't be a day's",
      200,
      [{ data: "24/12/2026", valor: "13.65" }],
    ],
  ])("refuses %s", async (_case, status, body) => {
    answer(status, body);
    await expect(fetchCdiRates("2026-12-24", "2026-12-27")).rejects.toThrow();
  });
});

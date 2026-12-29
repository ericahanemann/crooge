import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The bare client, answered by hand like `fetch` below.
const httpsAnswer = vi.fn<(url: string) => { status: number; body: string }>();
vi.mock("node:https", () => ({
  default: {
    get: (
      url: string,
      _options: unknown,
      callback: (
        res: PassThrough & { statusCode: number; headers: object },
      ) => void,
    ) => {
      const { status, body } = httpsAnswer(url);
      const res = Object.assign(new PassThrough(), {
        statusCode: status,
        headers: {},
      });
      queueMicrotask(() => {
        callback(res);
        res.end(body);
      });
      return { on: () => undefined };
    },
  },
}));

const { CdiUnavailableError, fetchCdiRates, resetCdiClient } = await import(
  "../../../src/modules/envelopes/cdi-source.ts"
);

const RATES = [{ data: "24/12/2026", valor: "0.050788" }];
const REJECTED = "<html><head><title>Request Rejected</title></head></html>";

function fetchAnswers(status: number, body: unknown) {
  const fetchMock = vi.fn(async (_url: string) =>
    typeof body === "string"
      ? new Response(body, { status })
      : Response.json(body, { status }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const get = () => fetchCdiRates("2026-12-24", "2026-12-27");

describe("fetchCdiRates", () => {
  beforeEach(() => {
    resetCdiClient();
    httpsAnswer.mockReset();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks and answers in ISO dates, while the API speaks Brazilian ones", async () => {
    const fetchMock = fetchAnswers(200, RATES);

    expect(await get()).toEqual([{ date: "2026-12-24", rate: 0.050788 }]);
    const url = new URL(fetchMock.mock.calls[0]?.[0] ?? "");
    expect(url.pathname).toContain("bcdata.sgs.12");
    expect(url.searchParams.get("dataInicial")).toBe("24/12/2026");
    expect(url.searchParams.get("dataFinal")).toBe("27/12/2026");
    expect(httpsAnswer).not.toHaveBeenCalled();
  });

  it("takes a 404 as nothing published yet, like the API means it", async () => {
    fetchAnswers(404, { erro: { detail: "Value(s) not found" } });
    expect(await get()).toEqual([]);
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

    expect(await get()).toEqual([{ date: "2026-12-24", rate: 0.06 }]);
    const second = new URL(fetchMock.mock.calls[1]?.[0]);
    expect(second.searchParams.get("dataInicial")).toBe("23/12/2026");
  });

  it.each([
    ["a 403", 403, "Forbidden"],
    ["the firewall's page with a 200", 200, REJECTED],
  ])(
    "tries the bare client when fetch is blocked (%s), and sticks with it",
    async (_case, status, body) => {
      const fetchMock = fetchAnswers(status, body);
      httpsAnswer.mockReturnValue({ status: 200, body: JSON.stringify(RATES) });

      expect(await get()).toHaveLength(1);
      expect(await get()).toHaveLength(1);

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(httpsAnswer).toHaveBeenCalledTimes(2);
      expect(console.warn).toHaveBeenCalledTimes(1);
    },
  );

  it("says it's blocked, and by whom, when every client is refused", async () => {
    fetchAnswers(403, "Forbidden");
    httpsAnswer.mockReturnValue({ status: 200, body: REJECTED });

    const error = await get().catch((e) => e);

    expect(error).toBeInstanceOf(CdiUnavailableError);
    expect(error.blocked).toBe(true);
    expect(error.message).toBe(
      "Central Bank API refused every client: fetch 403, https 200",
    );
  });

  it.each([
    ["a server error", 500, "oops"],
    ["another shape", 200, { erro: "?" }],
    ["a page that isn't the firewall's", 200, "<html>maintenance</html>"],
    [
      "a rate that can't be a day's",
      200,
      [{ data: "24/12/2026", valor: "13.65" }],
    ],
  ])("refuses %s without calling it a block", async (_case, status, body) => {
    fetchAnswers(status, body);

    const error = await get().catch((e) => e);

    expect(error).toBeInstanceOf(Error);
    expect(error.blocked).not.toBe(true);
    expect(httpsAnswer).not.toHaveBeenCalled();
  });
});

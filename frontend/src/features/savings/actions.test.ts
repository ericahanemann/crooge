import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../../tests/setup/msw-server";
import {
  deleteEnvelopeAction,
  updateEnvelopeAction,
  withdrawAction,
} from "./actions";

const API_URL = "http://localhost:3333/api/v1/envelopes";

vi.mock("@/server/session", () => ({
  getAccessToken: () => Promise.resolve("token-123"),
}));
vi.mock("@/i18n/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));

const movement = { amount: 100, date: "2026-05-19", everything: true };

describe("savings actions", () => {
  it("sends a withdrawal and accepts the empty response", async () => {
    let body: unknown;
    server.use(
      http.post(`${API_URL}/env-1/entries`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await withdrawAction("env-1", movement)).toEqual({ ok: true });
    expect(body).toEqual({ kind: "withdrawal", ...movement });
  });

  it("sends a removed goal as null, not as a missing field", async () => {
    let body: unknown;
    server.use(
      http.patch(`${API_URL}/env-1`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await updateEnvelopeAction("env-1", { name: "Trip", goal: null });
    expect(body).toEqual({ name: "Trip", goal: null });
  });

  // The backend rejects an empty body that claims to be JSON.
  it("sends no content type when there is no body", async () => {
    let contentType: string | null = "";
    server.use(
      http.delete(`${API_URL}/env-1`, ({ request }) => {
        contentType = request.headers.get("content-type");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await deleteEnvelopeAction("env-1")).toEqual({ ok: true });
    expect(contentType).toBeNull();
  });

  it.each([
    [422, { code: "insufficient_funds" }, "insufficient_funds"],
    [409, { code: "envelope_archived" }, "envelope_archived"],
    [404, { message: "envelope not found" }, "not_found"],
    [409, { code: "something_new" }, "unknown"],
    [400, { message: "validation error" }, "unknown"],
  ])("maps a %i with %o to %s", async (status, body, code) => {
    server.use(
      http.post(`${API_URL}/env-1/entries`, () =>
        HttpResponse.json(body, { status }),
      ),
    );

    expect(await withdrawAction("env-1", movement)).toEqual({
      ok: false,
      code,
    });
  });
});

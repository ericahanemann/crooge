import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { server } from "../../../tests/setup/msw-server";
import { payShareAction, undoPaymentAction } from "./actions";

const API_URL = "http://localhost:3333/api/v1/shared-expenses";

vi.mock("@/server/session", () => ({
  getAccessToken: () => Promise.resolve("token-123"),
}));

vi.mock("@/i18n/navigation", () => ({ redirect: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));

const payment = { amount: 100, date: "2026-05-19", category: "cat-food" };

describe("shared expense actions", () => {
  it("sends the payment and accepts the empty response", async () => {
    let body: unknown;
    server.use(
      http.post(`${API_URL}/share-1/pay`, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await payShareAction("share-1", payment)).toEqual({ ok: true });
    expect(body).toEqual(payment);
  });

  // The backend rejects an empty body that claims to be JSON.
  it("sends no content type when there is no body", async () => {
    let contentType: string | null = "";
    server.use(
      http.post(`${API_URL}/share-1/undo`, ({ request }) => {
        contentType = request.headers.get("content-type");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    expect(await undoPaymentAction("share-1")).toEqual({ ok: true });
    expect(contentType).toBeNull();
  });

  it.each([
    [409, { code: "share_amount_changed" }, "share_amount_changed"],
    [404, { code: "category_not_found" }, "category_not_found"],
    [404, { message: "shared expense not found" }, "not_found"],
    [409, { code: "something_new" }, "unknown"],
    [400, { message: "validation error" }, "unknown"],
  ])("maps a %i with %o to %s", async (status, body, code) => {
    server.use(
      http.post(`${API_URL}/share-1/pay`, () =>
        HttpResponse.json(body, { status }),
      ),
    );

    expect(await payShareAction("share-1", payment)).toEqual({
      ok: false,
      code,
    });
  });
});

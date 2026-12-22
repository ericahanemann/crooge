import { HttpResponse, http } from "msw";
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { server } from "../../../tests/setup/msw-server";
import { applySessionGate } from "./auth-proxy";

const API_URL = "http://localhost:3333/api/v1";

function request(path: string, cookies: Record<string, string> = {}) {
  const cookie = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });
}

function setCookie(response: NextResponse, name: string) {
  return response.cookies.get(name);
}

describe("applySessionGate", () => {
  it("redirects a signed-out visitor from an app page to the localized sign-in page", async () => {
    const en = await applySessionGate(
      request("/en/monthly"),
      NextResponse.next(),
    );
    expect(en.headers.get("location")).toBe("http://localhost:3000/en/signin");

    const pt = await applySessionGate(
      request("/pt-BR/mensal"),
      NextResponse.next(),
    );
    expect(pt.headers.get("location")).toBe(
      "http://localhost:3000/pt-BR/entrar",
    );
  });

  it("lets a signed-out visitor through to the sign-in page", async () => {
    const response = await applySessionGate(
      request("/en/signin"),
      NextResponse.next(),
    );
    expect(response.headers.get("location")).toBeNull();
  });

  it("refreshes an expired access token before the page renders instead of redirecting", async () => {
    server.use(
      http.post(`${API_URL}/sessions/refresh`, async ({ request }) => {
        expect(await request.json()).toEqual({ refreshToken: "refresh-1" });
        return HttpResponse.json({
          accessToken: "access-2",
          refreshToken: "refresh-2",
        });
      }),
    );

    const response = await applySessionGate(
      request("/en/monthly", { refresh_token: "refresh-1" }),
      NextResponse.next(),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(setCookie(response, "access_token")?.value).toBe("access-2");
    expect(setCookie(response, "refresh_token")?.value).toBe("refresh-2");
    expect(setCookie(response, "access_token")?.httpOnly).toBe(true);
  });

  it("clears the session and sends the visitor to sign in when the refresh is rejected", async () => {
    server.use(
      http.post(`${API_URL}/sessions/refresh`, () =>
        HttpResponse.json({ message: "invalid" }, { status: 401 }),
      ),
    );

    const response = await applySessionGate(
      request("/en/monthly", { refresh_token: "stale" }),
      NextResponse.next(),
    );

    expect(response.headers.get("location")).toBe(
      "http://localhost:3000/en/signin",
    );
    expect(setCookie(response, "refresh_token")?.value).toBe("");
  });

  it("shares one backend refresh between concurrent requests holding the same token", async () => {
    let calls = 0;
    server.use(
      http.post(`${API_URL}/sessions/refresh`, () => {
        calls++;
        return HttpResponse.json({
          accessToken: "access-b",
          refreshToken: "refresh-b",
        });
      }),
    );

    await Promise.all([
      applySessionGate(
        request("/en/monthly", { refresh_token: "shared" }),
        NextResponse.next(),
      ),
      applySessionGate(
        request("/en/profile", { refresh_token: "shared" }),
        NextResponse.next(),
      ),
    ]);

    expect(calls).toBe(1);
  });

  it("sends a signed-in user away from the sign-in page", async () => {
    server.use(
      http.get(`${API_URL}/me`, () => HttpResponse.json({ id: "u1" })),
    );

    const response = await applySessionGate(
      request("/en/signin", { access_token: "valid" }),
      NextResponse.next(),
    );

    expect(response.headers.get("location")).toBe("http://localhost:3000/en");
  });

  it("clears a rejected access token on the sign-in page instead of redirecting (no redirect loop)", async () => {
    server.use(
      http.get(`${API_URL}/me`, () =>
        HttpResponse.json({ message: "unauthorized" }, { status: 401 }),
      ),
    );

    const response = await applySessionGate(
      request("/en/signin", { access_token: "revoked" }),
      NextResponse.next(),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(setCookie(response, "access_token")?.value).toBe("");
  });

  it("leaves next-intl's own locale redirect untouched", async () => {
    const intlRedirect = NextResponse.redirect("http://localhost:3000/en");
    const response = await applySessionGate(request("/"), intlRedirect);
    expect(response).toBe(intlRedirect);
  });
});

import { describe, expect, it } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";

describe("sitemap", () => {
  it("lists only the public pages, in every locale, as absolute URLs", () => {
    expect(sitemap().map((entry) => entry.url)).toEqual([
      "http://localhost:3000/en/signin",
      "http://localhost:3000/pt-BR/entrar",
      "http://localhost:3000/en/signup",
      "http://localhost:3000/pt-BR/cadastro",
    ]);
  });

  it("pairs each page with its translation as hreflang alternates", () => {
    const ptSignin = sitemap().find((entry) => entry.url.endsWith("/entrar"));

    expect(ptSignin?.alternates?.languages).toEqual({
      en: "http://localhost:3000/en/signin",
      "pt-BR": "http://localhost:3000/pt-BR/entrar",
    });
  });
});

describe("robots", () => {
  it("allows crawling and points at the sitemap", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/" },
      sitemap: "http://localhost:3000/sitemap.xml",
    });
  });
});

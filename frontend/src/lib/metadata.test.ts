import { createTranslator } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json" with { type: "json" };
import ptBR from "@/i18n/messages/pt-BR.json" with { type: "json" };
import { pageMetadata } from "./metadata";

const intl = vi.hoisted(() => ({ locale: "en" }));

// The real translations for the active locale, so the tests also catch a
// title key missing from either message file.
vi.mock("next-intl/server", () => ({
  getLocale: () => Promise.resolve(intl.locale),
  getTranslations: (namespace: "metadata.titles") => {
    const messages = intl.locale === "pt-BR" ? ptBR : en;
    return Promise.resolve(
      createTranslator({ locale: intl.locale, messages, namespace }),
    );
  },
}));

describe("pageMetadata", () => {
  beforeEach(() => {
    intl.locale = "en";
  });

  it("titles an app page in the visitor's language, without a canonical URL", async () => {
    intl.locale = "pt-BR";

    const metadata = await pageMetadata("monthly")();

    expect(metadata).toEqual({ title: "Mensal" });
  });

  it("gives an indexable page a canonical URL at its localized slug", async () => {
    intl.locale = "pt-BR";

    const metadata = await pageMetadata("signin", {
      canonicalPath: "/signin",
    })();

    expect(metadata.title).toBe("Entrar");
    expect(metadata.alternates?.canonical).toBe("/pt-BR/entrar");
  });

  it("has a title for every page in both languages", async () => {
    for (const locale of ["en", "pt-BR"]) {
      intl.locale = locale;
      for (const key of [
        "dashboard",
        "monthly",
        "currentStatement",
        "statementsSummary",
        "profile",
        "signin",
        "signup",
      ] as const) {
        const { title } = await pageMetadata(key)();
        expect(title, `${locale} ${key}`).toMatch(/\S/);
        expect(title, `${locale} ${key}`).not.toContain("metadata.titles");
      }
    }
  });
});

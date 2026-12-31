import { screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import ptMessages from "@/i18n/messages/pt-BR.json" with { type: "json" };
import { render } from "../../../tests/setup/test-utils";
import { PageLoading } from "./page-loading";

describe("PageLoading", () => {
  it("says it's loading in the page's language", () => {
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptMessages}>
        <PageLoading />
      </NextIntlClientProvider>,
    );

    expect(screen.getByText("CARREGANDO...")).toBeInTheDocument();
  });
});

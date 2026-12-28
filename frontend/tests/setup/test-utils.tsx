import { type RenderOptions, render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { ThemeProvider } from "next-themes";
import type { ReactElement, ReactNode } from "react";
import messages from "@/i18n/messages/en.json" with { type: "json" };

function Providers({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="en" messages={messages}>
      <ThemeProvider attribute="class">{children}</ThemeProvider>
    </NextIntlClientProvider>
  );
}

/**
 * Real components render inside next-intl/next-themes providers — test them
 * the same way. Passed as `wrapper` so that `rerender` keeps them too.
 */
function renderWithProviders(ui: ReactElement, options?: RenderOptions) {
  return render(ui, { wrapper: Providers, ...options });
}

export * from "@testing-library/react";
export { renderWithProviders as render };

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { render } from "../../../tests/setup/test-utils";
import { AuthPageShell } from "./auth-page-shell";

describe("AuthPageShell", () => {
  it("gives the page a single level-one heading naming what it's for", () => {
    render(
      <AuthPageShell
        heading="Sign in to Crooge"
        title="STAY CROOOOOGY"
        subtitle="Back at it. Respect."
      >
        <form aria-label="Sign in" />
      </AuthPageShell>,
    );

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent("Sign in to Crooge");
  });
});

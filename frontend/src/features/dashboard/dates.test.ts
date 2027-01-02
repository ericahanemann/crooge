import { describe, expect, it } from "vitest";
import { monthName, previousMonth, shortDate } from "./dates";

describe("dates", () => {
  it("writes them in the page's language", () => {
    expect(shortDate("2027-01-28", "en")).toBe("Jan 28");
    expect(monthName("2027-02", "pt-BR")).toBe("fevereiro");
    expect(monthName("2027-02", "en", "short")).toBe("Feb");
  });

  it("finds the month before, also across years", () => {
    expect(previousMonth("2027-11")).toBe("2027-10");
    expect(previousMonth("2027-01")).toBe("2026-12");
  });
});

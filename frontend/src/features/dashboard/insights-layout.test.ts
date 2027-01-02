import { describe, expect, it } from "vitest";
import { INSIGHTS, type Insight, layoutInsights } from "./insights-layout";

const SMALL = INSIGHTS.filter((insight) => insight !== "recurring");

/** Every combination of cards someone could have. */
const combinations: Insight[][] = Array.from(
  { length: 2 ** INSIGHTS.length - 1 },
  (_, i) => INSIGHTS.filter((_, bit) => ((i + 1) >> bit) & 1),
);

/** What a card takes up of the six columns, with two (`@xl`) or three (`@4xl`). */
function span(classes: string | undefined, size: "@xl" | "@4xl") {
  const read = (utility: string) =>
    Number(
      classes
        ?.split(" ")
        .find((name) => name.startsWith(`${size}:${utility}-`))
        ?.split("-")
        .at(-1) ?? Number.NaN,
    );
  return {
    columns: read("col-span"),
    rows: read("row-span") || 1,
    start: read("col-start") || undefined,
  };
}

/** Puts the cards where a dense grid does, and returns what each cell has. */
function place(present: Insight[], size: "@xl" | "@4xl"): boolean[][] {
  const layout = layoutInsights(present);
  const cells: boolean[][] = [];
  const row = (index: number) => {
    cells[index] ??= Array(6).fill(false);
    return cells[index];
  };
  for (const insight of present) {
    const { columns, rows, start } = span(layout.get(insight), size);
    expect(columns, `${insight} has a width`).toBeGreaterThan(0);
    const starts = start ? [start - 1] : [0, 1, 2, 3, 4, 5];
    for (let top = 0, placed = false; !placed; top++) {
      for (const left of starts) {
        const area = Array.from({ length: rows }, (_, i) => row(top + i));
        const fits =
          left + columns <= 6 &&
          area.every((r) => r.slice(left, left + columns).every((c) => !c));
        if (!fits) continue;
        for (const r of area) r.fill(true, left, left + columns);
        placed = true;
        break;
      }
    }
  }
  return cells;
}

describe("layoutInsights", () => {
  it.each(["@xl", "@4xl"] as const)(
    "leaves no holes at %s, whichever cards there are",
    (size) => {
      for (const present of combinations) {
        const holes = place(present, size)
          .flat()
          .filter((cell) => !cell);
        expect(holes, present.join(", ")).toHaveLength(0);
      }
    },
  );

  it("has three small cards in the first row, and two beside the recurring expenses", () => {
    const layout = layoutInsights([...INSIGHTS]);
    for (const insight of SMALL.slice(0, 3)) {
      expect(span(layout.get(insight), "@4xl").start).toBeUndefined();
    }
    expect(span(layout.get("recurring"), "@4xl")).toEqual({
      columns: 4,
      rows: 2,
      start: 1,
    });
    for (const insight of SMALL.slice(3)) {
      expect(span(layout.get(insight), "@4xl").start).toBe(5);
    }
  });
});

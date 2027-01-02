/** The dashboard's cards, in the order they come in a single column. */
export const INSIGHTS = [
  "emergencyFund",
  "bestCard",
  "offUsual",
  "recurring",
  "monthYield",
  "smallPurchases",
] as const;

export type Insight = (typeof INSIGHTS)[number];

/** Side by side with two columns, as long as both are there. */
const PAIRS: Partial<Record<Insight, Insight>> = {
  emergencyFund: "bestCard",
  bestCard: "emergencyFund",
  monthYield: "smallPurchases",
  smallPurchases: "monthYield",
};

/** For the three column layout, by how many cards share the row. */
const SHARE_OF_ROW: Record<number, string> = {
  1: "@4xl:col-span-6",
  2: "@4xl:col-span-3",
  3: "@4xl:col-span-2",
};

/**
 * Where each card goes, as classes for a cell of the grid in `InsightsGrid`.
 * Most users don't have all of the cards, and the ones they do have fill the
 * rows without leaving holes.
 *
 * With three columns, the list of recurring expenses is the big one: it takes
 * two of them, with up to two small cards stacked beside it, and the other
 * small cards share the row above.
 */
export function layoutInsights(present: Insight[]): Map<Insight, string> {
  const small = present.filter((insight) => insight !== "recurring");
  const hasRecurring = small.length < present.length;
  const firstRow = countInFirstRow(small.length, hasRecurring);
  const rest = small.length - firstRow;

  const wide = (insight: Insight): string => {
    if (insight === "recurring") {
      if (rest === 0) return "@4xl:col-span-6";
      return rest === 1
        ? "@4xl:col-start-1 @4xl:col-span-4"
        : "@4xl:col-start-1 @4xl:col-span-4 @4xl:row-span-2";
    }
    if (small.indexOf(insight) < firstRow) return SHARE_OF_ROW[firstRow] ?? "";
    return hasRecurring
      ? "@4xl:col-start-5 @4xl:col-span-2"
      : (SHARE_OF_ROW[rest] ?? "");
  };

  return new Map(
    present.map((insight) => {
      const pair = PAIRS[insight];
      const medium =
        pair && present.includes(pair) ? "@xl:col-span-3" : "@xl:col-span-6";
      return [insight, `${medium} ${wide(insight)}`];
    }),
  );
}

function countInFirstRow(small: number, hasRecurring: boolean): number {
  if (small >= 4) return small - 2;
  return hasRecurring && small < 3 ? 0 : small;
}

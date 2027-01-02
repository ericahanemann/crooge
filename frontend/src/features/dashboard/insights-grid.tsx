import type { ReactNode } from "react";
import { INSIGHTS, type Insight, layoutInsights } from "./insights-layout";

/**
 * Lays out whichever cards there are, in one to three columns.
 *
 * Goes by the width it has (container queries) and not the screen's: the
 * sidebar takes up a different part of it when it's collapsed.
 */
export function InsightsGrid({
  cards,
}: {
  /** What's missing or null isn't there. */
  cards: Partial<Record<Insight, ReactNode>>;
}) {
  const present = INSIGHTS.filter((insight) => cards[insight]);
  if (present.length === 0) return null;
  const layout = layoutInsights(present);
  return (
    <div className="@container">
      {/* Dense, so that a card that comes later in the page can take its place in the first row. */}
      <div className="grid grid-cols-1 gap-5 @xl:grid-cols-6 @4xl:grid-flow-row-dense">
        {present.map((insight) => (
          <div key={insight} className={`min-w-0 ${layout.get(insight)}`}>
            {cards[insight]}
          </div>
        ))}
      </div>
    </div>
  );
}

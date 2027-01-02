import { getProfile } from "@/features/auth/queries";
import { BestCardCard } from "./best-card-card";
import { EmergencyFundCard } from "./emergency-fund-card";
import { InsightsGrid } from "./insights-grid";
import { LoadError } from "./load-error";
import { MonthYieldCard } from "./month-yield-card";
import { OffUsualCard } from "./off-usual-card";
import type { InsightsData } from "./queries";
import { RecurringCard } from "./recurring-card";
import { SmallPurchasesCard } from "./small-purchases-card";

/**
 * The cards below the headline. Only the ones with something to say are
 * there, which is why they stream in together: where each one goes depends on
 * the others.
 *
 * @param data - already on its way, started by the page
 */
export async function InsightsSection({
  data,
}: {
  data: Promise<InsightsData | null>;
}) {
  const [insights, { currency }] = await Promise.all([data, getProfile()]);
  if (!insights) return <LoadError />;
  const {
    emergencyFund,
    bestCard,
    offUsual,
    recurring,
    monthYield,
    smallPurchases,
    categories,
  } = insights;

  return (
    <InsightsGrid
      cards={{
        emergencyFund: emergencyFund && (
          <EmergencyFundCard fund={emergencyFund} currency={currency} />
        ),
        bestCard: bestCard && <BestCardCard bestCard={bestCard} />,
        offUsual: offUsual.length > 0 && (
          <OffUsualCard
            offUsual={offUsual}
            categories={categories}
            currency={currency}
          />
        ),
        recurring: recurring.length > 0 && (
          <RecurringCard recurring={recurring} currency={currency} />
        ),
        monthYield: monthYield && (
          <MonthYieldCard monthYield={monthYield} currency={currency} />
        ),
        smallPurchases: smallPurchases && (
          <SmallPurchasesCard
            smallPurchases={smallPurchases}
            currency={currency}
          />
        ),
      }}
    />
  );
}

import type { EnvelopeInvestment } from "../../generated/prisma/client.ts";
import { daysBetween } from "./calendar.ts";

/**
 * Percent of the yield taken by the IOF, by days since the deposit, starting
 * at 1 and zero from the 30th on (Decreto 6.306/2007, art. 32 and annex).
 */
const IOF_PERCENT = [
  96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36,
  33, 30, 26, 23, 20, 16, 13, 10, 6, 3,
];

/** Income tax on fixed income, by days since the deposit (Lei 11.033/2004, art. 1). */
function incomeTaxPercent(days: number): number {
  if (days <= 180) return 22.5;
  if (days <= 360) return 20;
  if (days <= 720) return 17.5;
  return 15;
}

/** LCI and LCA issued from here on pay 5% (Lei 15.588/2026). Older ones stay exempt for good. */
const LCI_LCA_TAXED_FROM = "2027-01-01";

/**
 * The share of a deposit's yield, from 0 to 1, that taxes would take if it
 * were withdrawn on `date`. An estimate: the bank is who really withholds
 * it, and only on the yield, never on what was deposited.
 */
export function taxRate(
  investment: EnvelopeInvestment | null,
  depositedOn: string,
  date: string,
): number {
  if (!investment) return 0;
  // No IOF: the decree sets it to zero for LCA, and LCI isn't charged either.
  if (investment === "LCI_LCA") {
    return depositedOn < LCI_LCA_TAXED_FROM ? 0 : 0.05;
  }
  const days = daysBetween(depositedOn, date);
  const iof = (IOF_PERCENT[Math.max(days, 1) - 1] ?? 0) / 100;
  // Income tax is charged on what the IOF left.
  return iof + (1 - iof) * (incomeTaxPercent(days) / 100);
}

import type { EnvelopeDetail } from "@/lib/types";

/**
 * The estimated tax on receiving `amount` today. The backend sends what each
 * deposit would give, so this only goes through them in order: the tax rules
 * themselves stay in one place.
 */
export function withdrawalTax(
  amount: number,
  withdrawable: EnvelopeDetail["withdrawable"],
): number {
  let missing = amount;
  let total = 0;
  for (const { net, tax } of withdrawable) {
    if (missing <= 0) break;
    if (net <= 0) {
      total += tax;
      continue;
    }
    const part = Math.min(missing / net, 1);
    total += tax * part;
    missing -= net * part;
  }
  return Math.round(total * 100) / 100;
}

/** Money as integer cents, so sums and comparisons are exact. */
export function toCents(amount: { toString(): string } | number): number {
  return Math.round(Number(amount) * 100);
}

/** `value * numerator / denominator` rounded down. BigInt because the product of two amounts at the column's limit is far past what a float holds exactly. */
function scaleDown(value: number, numerator: number, denominator: number) {
  return Number((BigInt(value) * BigInt(numerator)) / BigInt(denominator));
}

/**
 * Splits one friend's share of a whole purchase across its installments, in
 * proportion to each installment's own amount. All values are in cents.
 *
 * Not an even split like `generateInstallments`: there the last installment
 * absorbs the whole rounding remainder, which can be several cents, so two
 * people's shares rounded the same way could exceed that installment by
 * more than a rounding error. Taking the difference between running totals
 * keeps the sum exact, a 100% share equal to the installments themselves,
 * and every share less than one cent above its exact proportion.
 */
export function splitShare(
  shareCents: number,
  installmentCents: number[],
): number[] {
  const total = installmentCents.reduce((sum, cents) => sum + cents, 0);
  let runningTotal = 0;
  let allocated = 0;
  return installmentCents.map((cents) => {
    runningTotal += cents;
    const target = scaleDown(shareCents, runningTotal, total);
    const share = target - allocated;
    allocated = target;
    return share;
  });
}

/**
 * Applies a share set on one installment to another one of the same
 * purchase. Installments differ by a few cents when the total doesn't
 * divide evenly, so copying the amount as is could exceed the smaller one.
 */
export function scaleShare(
  shareCents: number,
  fromInstallmentCents: number,
  toInstallmentCents: number,
): number {
  return scaleDown(shareCents, toInstallmentCents, fromInstallmentCents);
}

/** Money as integer cents, so splits and sums are exact. `NaN` for anything that isn't an amount. */
export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

/** The way an amount is written in a form field. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

/**
 * What each friend owes when `total` is split between them and the user.
 * Rounded down, so the leftover cents are the user's: R$100 between three
 * people is 33.33 for each friend and 33.34 for them. `fixed` is what some
 * people already owe or paid and can't be changed; the rest is split.
 */
export function equalShare(
  totalCents: number,
  fixedCents: number,
  friends: number,
): number {
  return Math.max(Math.floor((totalCents - fixedCents) / (friends + 1)), 0);
}

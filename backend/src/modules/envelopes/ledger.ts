import type { EnvelopeEntryKind } from "../../generated/prisma/client.ts";
import { toCents } from "../shared-expenses/split.ts";

/** Cents by kind, signed the way entries are stored. */
type Sum = { kind: EnvelopeEntryKind; amount: { toString(): string } | null };

/** An envelope's totals, from the sum of each kind of entry. */
export function envelopeTotals(sums: Sum[]) {
  const centsOf = (...kinds: EnvelopeEntryKind[]) =>
    sums
      .filter((sum) => kinds.includes(sum.kind))
      .reduce((cents, sum) => cents + toCents(sum.amount ?? 0), 0);

  const deposited = centsOf("STARTING", "DEPOSIT");
  // Subtracted from zero rather than negated, which would give -0.
  const withdrawn = 0 - centsOf("WITHDRAWAL");
  const yielded = centsOf("ADJUSTMENT");
  return {
    total: (deposited - withdrawn + yielded) / 100,
    deposited: deposited / 100,
    withdrawn: withdrawn / 100,
    yielded: yielded / 100,
  };
}

/**
 * The lowest and highest an envelope has been at the end of any day, in
 * cents, given what changed on each day in order. Within a day the order
 * doesn't matter: people don't record the time, so a withdrawal typed before
 * that day's deposit isn't a mistake.
 */
export function dailyExtremes(dailyCents: number[]): {
  lowest: number;
  highest: number;
} {
  let running = 0;
  let lowest = 0;
  let highest = 0;
  for (const cents of dailyCents) {
    running += cents;
    lowest = Math.min(lowest, running);
    highest = Math.max(highest, running);
  }
  return { lowest, highest };
}

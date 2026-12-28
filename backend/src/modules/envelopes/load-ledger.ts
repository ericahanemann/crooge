import type { Prisma } from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import { toCents } from "../shared-expenses/split.ts";
import { isoDate, lastMonths, todayInBrazil } from "./calendar.ts";
import { type CdiRates, getCdiRates } from "./cdi-rates.ts";
import { cdiUnavailable } from "./envelope-error.ts";
import {
  type Ledger,
  type LedgerInput,
  replay,
  totalBefore,
} from "./ledger.ts";

/** What `replay` needs to know about an envelope. */
export const ledgerInclude = {
  entries: true,
  rates: { orderBy: { effectiveFrom: "asc" } },
} satisfies Prisma.EnvelopeInclude;

export type LedgerEnvelope = Prisma.EnvelopeGetPayload<{
  include: typeof ledgerInclude;
}>;

const NO_RATES: CdiRates = { days: [] };

function toInput({ entries, rates, investment }: LedgerEnvelope): LedgerInput {
  return {
    entries: entries.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      amount: toCents(entry.amount),
      date: isoDate(entry.date),
      createdAt: entry.createdAt,
      everything: entry.everything,
    })),
    rates: rates.map((rate) => ({
      from: isoDate(rate.effectiveFrom),
      cdiPercent: rate.cdiPercent === null ? null : Number(rate.cdiPercent),
    })),
    investment,
  };
}

/** The first date an envelope needs the CDI for: when it had both money and a rate. Undefined if it never yielded. */
function yieldsSince(
  { entries, rates }: LedgerEnvelope,
  alsoFrom?: string,
): string | undefined {
  const rate = rates.find((r) => r.cdiPercent !== null);
  if (!rate) return undefined;
  const dates = entries.map((entry) => isoDate(entry.date));
  if (alsoFrom) dates.push(alsoFrom);
  const firstEntry = dates.sort()[0] ?? todayInBrazil();
  const rateFrom = isoDate(rate.effectiveFrom);
  return [firstEntry, rateFrom].sort()[1];
}

/** The CDI rates these envelopes need, looked up once for all of them, and only if one does. */
async function ratesFor(
  envelopes: LedgerEnvelope[],
  alsoFrom?: string,
): Promise<CdiRates> {
  const [since] = envelopes
    .map((envelope) => yieldsSince(envelope, alsoFrom))
    .filter((date) => date !== undefined)
    .sort();
  return since ? getCdiRates(since, todayInBrazil()) : NO_RATES;
}

/** Works out each envelope's ledger, by its id. */
export async function loadLedgers(
  envelopes: LedgerEnvelope[],
): Promise<{ ledgers: Map<string, Ledger>; cdi: CdiRates }> {
  const cdi = await ratesFor(envelopes);
  const today = todayInBrazil();
  return {
    cdi,
    ledgers: new Map(
      envelopes.map((envelope) => [
        envelope.id,
        replay(toInput(envelope), cdi.days, today),
      ]),
    ),
  };
}

/**
 * How much there was in all of these envelopes at the end of each of the last
 * `count` months, before taxes. The last one is the current month, so far.
 *
 * Worked out from the history like everything else, so correcting an old
 * entry corrects the past too. An envelope that was deleted is gone from it.
 *
 * @param cdi - what `loadLedgers` got for these same envelopes
 */
export function monthlyTotals(
  envelopes: LedgerEnvelope[],
  cdi: CdiRates,
  count: number,
): { month: string; total: number }[] {
  const inputs = envelopes.map(toInput);
  return lastMonths(todayInBrazil(), count).map(({ month, next }) => ({
    month,
    total: inputs.reduce(
      (cents, input) => cents + totalBefore(next, input, cdi.days),
      0,
    ),
  }));
}

export type LedgerReader = (envelope: LedgerEnvelope) => Ledger;

/**
 * Gets the rates a change to an envelope will need, before the database
 * transaction that makes it: that can take a while, and the transaction
 * holds a lock. Refuses if they can't be had, since a correction or a
 * withdrawal worked out without them would be wrong for good.
 *
 * @param date - of the entry being written, which may be older than the rest
 */
export async function prepareLedger(
  userId: string,
  id: string,
  date?: string,
): Promise<LedgerReader> {
  const envelope = await prisma.envelope.findFirst({
    where: { id, userId },
    include: ledgerInclude,
  });
  // One that isn't theirs is dealt with in the transaction.
  const cdi = envelope ? await ratesFor([envelope], date) : NO_RATES;
  const follows = envelope?.rates.some((rate) => rate.cdiPercent !== null);
  if (follows && cdi.annualPercent === undefined) throw cdiUnavailable();

  return (current) => replay(toInput(current), cdi.days, todayInBrazil());
}

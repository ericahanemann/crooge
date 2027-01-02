import { prisma } from "../../lib/prisma.ts";
import type { HistoryLine, Ledger } from "../envelopes/ledger.ts";
import { ledgerInclude, loadLedgers } from "../envelopes/load-ledger.ts";
import { toCents } from "../shared-expenses/split.ts";

/** In cents. */
export interface Savings {
  /** Undefined when no envelope is the emergency one. */
  emergencyFund?: {
    /** After taxes, and only the user's part. */
    available: number;
    /** A shared envelope has none of its own: that goal is for everyone's money together, which one person's part says nothing about. */
    goal?: number;
  };
  /** What all the envelopes made this month, which can be a loss. */
  yielded: number;
}

/** A correction counts: it's how someone whose envelope doesn't follow the CDI records what it made. */
const isYield = ({ kind }: HistoryLine) =>
  kind === "YIELD" || kind === "ADJUSTMENT";

export function yieldedIn(month: string, ledgers: Ledger[]): number {
  return ledgers
    .flatMap(({ history }) => history)
    .filter((line) => isYield(line) && line.date.startsWith(month))
    .reduce((cents, { amount }) => cents + amount, 0);
}

/** @param currentMonth - "YYYY-MM" */
export async function loadSavings(
  userId: string,
  currentMonth: string,
): Promise<Savings> {
  const envelopes = await prisma.envelope.findMany({
    where: { userId },
    include: {
      ...ledgerInclude,
      user: { select: { emergencyEnvelopeId: true } },
    },
  });
  const { ledgers } = await loadLedgers(envelopes);

  const emergency = envelopes.find(
    ({ id, user }) => id === user.emergencyEnvelopeId,
  );
  return {
    emergencyFund: emergency && {
      available: ledgers.get(emergency.id)?.available ?? 0,
      goal: emergency.goalAmount ? toCents(emergency.goalAmount) : undefined,
    },
    yielded: yieldedIn(currentMonth, [...ledgers.values()]),
  };
}

import type { EnvelopeInvestment } from "../../generated/prisma/client.ts";
import { isoDate } from "./calendar.ts";
import type { HistoryLine, Ledger } from "./ledger.ts";
import {
  type Ledgers,
  ledgerOf,
  type PersonLine,
  serializeShared,
  type ViewEnvelope,
} from "./shared-view.ts";

const HISTORY_KIND_TO_API = {
  STARTING: "starting",
  DEPOSIT: "deposit",
  WITHDRAWAL: "withdrawal",
  ADJUSTMENT: "adjustment",
  YIELD: "yield",
  TAX: "tax",
  JOINED: "joined",
  LEFT: "left",
} as const satisfies Record<(HistoryLine | PersonLine)["kind"], string>;

const INVESTMENT_TO_API = {
  CDB: "cdb",
  LCI_LCA: "lci_lca",
} as const satisfies Record<EnvelopeInvestment, string>;

export const INVESTMENT_TO_DB = {
  cdb: "CDB",
  lci_lca: "LCI_LCA",
} as const;

/** The totals of one envelope, or of several added up. */
export function serializeTotals(ledgers: Ledger[]) {
  const sum = (
    key:
      | "total"
      | "available"
      | "deposited"
      | "withdrawn"
      | "taxed"
      | "yielded",
  ) => ledgers.reduce((cents, ledger) => cents + ledger[key], 0) / 100;
  return {
    total: sum("total"),
    available: sum("available"),
    deposited: sum("deposited"),
    withdrawn: sum("withdrawn"),
    taxed: sum("taxed"),
    yielded: sum("yielded"),
  };
}

export const isEmergency = ({ id, user }: ViewEnvelope): boolean =>
  user.emergencyEnvelope?.id === id;

export function serializeEnvelope(
  envelope: ViewEnvelope,
  ledgers: Ledgers,
  annualPercent: number | undefined,
) {
  const { cdiPercent, investment, availableFrom, sharedEnvelope } = envelope;
  const { goalAmount, goalDate } = sharedEnvelope ?? envelope;
  return {
    id: envelope.id,
    name: envelope.name,
    ...serializeTotals([ledgerOf(ledgers, envelope)]),
    goal: goalAmount
      ? {
          amount: Number(goalAmount),
          date: goalDate ? isoDate(goalDate) : undefined,
        }
      : undefined,
    yield:
      cdiPercent && investment
        ? {
            cdiPercent: Number(cdiPercent),
            investment: INVESTMENT_TO_API[investment],
            annualPercent,
          }
        : undefined,
    availableFrom: availableFrom ? isoDate(availableFrom) : undefined,
    archived: envelope.archivedAt !== null,
    emergency: isEmergency(envelope),
    shared: sharedEnvelope
      ? serializeShared(sharedEnvelope, ledgers, envelope.userId)
      : undefined,
  };
}

export function serializeHistoryLine(line: HistoryLine | PersonLine) {
  const { id, kind, amount, date } = line;
  return {
    id,
    kind: HISTORY_KIND_TO_API[kind],
    amount: amount / 100,
    date,
    person: "person" in line ? line.person : undefined,
  };
}

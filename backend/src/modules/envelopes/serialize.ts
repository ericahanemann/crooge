import type {
  Envelope,
  EnvelopeEntry,
  EnvelopeEntryKind,
} from "../../generated/prisma/client.ts";
import { envelopeTotals } from "./ledger.ts";

const ENTRY_KIND_TO_API = {
  STARTING: "starting",
  DEPOSIT: "deposit",
  WITHDRAWAL: "withdrawal",
  ADJUSTMENT: "adjustment",
} as const satisfies Record<EnvelopeEntryKind, string>;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

/** `sums` is the sum of each kind of entry in this envelope. */
export function serializeEnvelope(
  envelope: Envelope,
  sums: Parameters<typeof envelopeTotals>[0],
) {
  const { goalAmount, goalDate } = envelope;
  return {
    id: envelope.id,
    name: envelope.name,
    ...envelopeTotals(sums),
    goal: goalAmount
      ? {
          amount: Number(goalAmount),
          date: goalDate ? isoDate(goalDate) : undefined,
        }
      : undefined,
    archived: envelope.archivedAt !== null,
  };
}

export function serializeEnvelopeEntry(entry: EnvelopeEntry) {
  return {
    id: entry.id,
    kind: ENTRY_KIND_TO_API[entry.kind],
    amount: Number(entry.amount),
    date: isoDate(entry.date),
  };
}

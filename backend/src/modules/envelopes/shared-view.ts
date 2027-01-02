import type { Prisma } from "../../generated/prisma/client.ts";
import { isoDate, todayInBrazil } from "./calendar.ts";
import type { HistoryLine, Ledger } from "./ledger.ts";
import { type LedgerEnvelope, ledgerInclude } from "./load-ledger.ts";

/**
 * What people who share an envelope see of each other: name, picture, how
 * much they have in it, and what they put in and took out since they joined.
 * Not how it yields, the taxes, the corrections, or what happened before.
 * Nothing else about another member may leave the backend.
 */

const personSelect = { select: { id: true, name: true, avatarUrl: true } };

/** Everything needed to show an envelope of the user's, shared or not. */
export const viewInclude = {
  ...ledgerInclude,
  // The owner's emergency one, which may be this or another.
  user: {
    select: { emergencyEnvelope: { select: { id: true, name: true } } },
  },
  sharedEnvelope: {
    include: {
      members: {
        include: { ...ledgerInclude, user: personSelect },
        orderBy: [{ joinedAt: "asc" }, { id: "asc" }],
      },
      invites: {
        include: { user: personSelect },
        orderBy: { createdAt: "asc" },
      },
      departures: { include: { user: personSelect } },
    },
  },
} satisfies Prisma.EnvelopeInclude;

export type ViewEnvelope = Prisma.EnvelopeGetPayload<{
  include: typeof viewInclude;
}>;

type Shared = NonNullable<ViewEnvelope["sharedEnvelope"]>;
type Member = Shared["members"][number];

export type Person = Member["user"];

/** By envelope id. */
export type Ledgers = Map<string, Ledger>;

/** The user's envelopes and every other part of the shared ones, each once. */
export function envelopesInView(envelopes: ViewEnvelope[]): LedgerEnvelope[] {
  const all = envelopes.flatMap((envelope): LedgerEnvelope[] => [
    envelope,
    ...(envelope.sharedEnvelope?.members ?? []),
  ]);
  return [...new Map(all.map((envelope) => [envelope.id, envelope])).values()];
}

export function ledgerOf(ledgers: Ledgers, { id }: { id: string }): Ledger {
  const ledger = ledgers.get(id);
  if (!ledger) throw new Error(`no ledger for envelope ${id}`);
  return ledger;
}

export function serializeShared(
  shared: Shared,
  ledgers: Ledgers,
  userId: string,
) {
  const parts = shared.members.map((member) => ({
    member,
    ledger: ledgerOf(ledgers, member),
  }));
  const sum = (key: "total" | "available") =>
    parts.reduce((cents, { ledger }) => cents + ledger[key], 0) / 100;
  return {
    isManager: shared.managerId === userId,
    total: sum("total"),
    available: sum("available"),
    members: parts.map(({ member, ledger }) => ({
      user: member.user,
      isMe: member.userId === userId,
      isManager: member.userId === shared.managerId,
      total: ledger.total / 100,
    })),
    invites: shared.invites.map(({ id, user }) => ({ id, user })),
  };
}

/** A line of the history that's about someone else. */
export interface PersonLine extends Omit<HistoryLine, "kind"> {
  kind: "STARTING" | "DEPOSIT" | "WITHDRAWAL" | "JOINED" | "LEFT";
  /** Null: they've deleted their account. */
  person: Person | null;
}

/** What the others did, oldest first. */
export function othersHistory(
  shared: Shared,
  ledgers: Ledgers,
  userId: string,
): PersonLine[] {
  const lines = shared.members
    .filter((member) => member.userId !== userId)
    .flatMap((member) =>
      memberHistory(shared, member, ledgerOf(ledgers, member)),
    );
  const departures = shared.departures.map(
    ({ id, user, date }): PersonLine => ({
      id,
      kind: "LEFT",
      amount: 0,
      date: isoDate(date),
      person: user,
    }),
  );
  return [...lines, ...departures];
}

function memberHistory(
  shared: Shared,
  { id, user, joinedAt }: Member,
  { history }: Ledger,
): PersonLine[] {
  const since = todayInBrazil(joinedAt ?? shared.createdAt);
  const lines: PersonLine[] = [];
  // Not for whoever started it: they didn't join anything.
  if (joinedAt && joinedAt > shared.createdAt) {
    lines.push({
      id: `joined-${id}`,
      kind: "JOINED",
      amount: 0,
      date: since,
      person: user,
    });
  }
  const before = history
    .filter((line) => line.date < since)
    .reduce((cents, line) => cents + line.amount, 0);
  if (before > 0) {
    lines.push({
      id: `before-${id}`,
      kind: "STARTING",
      amount: before,
      date: since,
      person: user,
    });
  }
  for (const line of history) {
    if (line.date < since) continue;
    const { kind } = line;
    if (kind === "STARTING" || kind === "DEPOSIT" || kind === "WITHDRAWAL") {
      lines.push({ ...line, kind, person: user });
    }
  }
  return lines;
}

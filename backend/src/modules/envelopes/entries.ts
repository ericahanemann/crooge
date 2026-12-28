import type {
  Envelope,
  EnvelopeEntry,
  Prisma,
} from "../../generated/prisma/client.ts";
import { MAX_MONEY } from "../../http/schemas/common.ts";
import { ensureSystemCategory } from "../categories/ensure-system-category.ts";
import { toCents } from "../shared-expenses/split.ts";
import {
  emptiedLater,
  entryNotEditable,
  entryNotFound,
  envelopeArchived,
  envelopeNotFound,
  envelopeTooLarge,
  insufficientFunds,
} from "./envelope-error.ts";
import type { Ledger } from "./ledger.ts";
import { type LedgerReader, ledgerInclude } from "./load-ledger.ts";

/**
 * Everything that changes an envelope's entries, and the transaction that
 * mirrors a deposit or withdrawal in the month. Each function runs inside a
 * database transaction, starts by locking the envelope, and ends by checking
 * the whole history (`assertValidHistory`), which rolls it back if broken.
 */

/**
 * Loads one of the user's envelopes and locks it, so that two withdrawals
 * at the same time can't each see enough money for themselves.
 */
export async function lockEnvelope(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<Envelope> {
  await tx.$queryRaw`
    SELECT id FROM envelopes WHERE id = ${id} AND user_id = ${userId} FOR UPDATE
  `;
  const envelope = await tx.envelope.findFirst({ where: { id, userId } });
  if (!envelope) throw envelopeNotFound();
  return envelope;
}

/** An archived envelope is empty, and nothing in its history can change that. */
async function lockOpenEnvelope(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
): Promise<Envelope> {
  const envelope = await lockEnvelope(tx, userId, id);
  if (envelope.archivedAt) throw envelopeArchived();
  return envelope;
}

/** The envelope as it is now, in the middle of the transaction. */
export async function currentLedger(
  tx: Prisma.TransactionClient,
  id: string,
  readLedger: LedgerReader,
): Promise<Ledger> {
  return readLedger(
    await tx.envelope.findUniqueOrThrow({
      where: { id },
      include: ledgerInclude,
    }),
  );
}

/**
 * An envelope can't have held less than nothing on any day, not just today:
 * adding a withdrawal dated before the deposit it came from, or deleting a
 * deposit that was already spent, is refused.
 */
async function assertValidHistory(
  tx: Prisma.TransactionClient,
  id: string,
  readLedger: LedgerReader,
): Promise<void> {
  const { overdrawn, highest } = await currentLedger(tx, id, readLedger);
  if (overdrawn) throw insufficientFunds();
  // Correcting the total to zero is an entry of its whole size.
  if (highest > toCents(MAX_MONEY)) throw envelopeTooLarge();
}

/**
 * Money added before everything was taken out would vanish with it, and look
 * like a loss. On the same day it's fine: it counts as added afterwards.
 */
async function assertNotEmptiedAfter(
  tx: Prisma.TransactionClient,
  envelopeId: string,
  date: Date,
): Promise<void> {
  const emptied = await tx.envelopeEntry.count({
    where: { envelopeId, everything: true, date: { gt: date } },
  });
  if (emptied > 0) throw emptiedLater();
}

/** Records a deposit or withdrawal, along with the transaction that shows it in the month. */
async function moveMoney(
  tx: Prisma.TransactionClient,
  envelope: Envelope,
  kind: "DEPOSIT" | "WITHDRAWAL",
  {
    amount,
    date,
    everything = false,
  }: { amount: number; date: Date; everything?: boolean },
): Promise<void> {
  const isDeposit = kind === "DEPOSIT";
  const entry = await tx.envelopeEntry.create({
    data: {
      envelopeId: envelope.id,
      kind,
      amount: isDeposit ? amount : -amount,
      date,
      everything,
    },
  });
  await tx.transaction.create({
    data: {
      userId: envelope.userId,
      type: isDeposit ? "EXPENSE" : "INCOME",
      category: await ensureSystemCategory(tx, envelope.userId, "envelope"),
      description: envelope.name,
      amount,
      date,
      envelopeEntryId: entry.id,
    },
  });
}

export async function deposit(
  tx: Prisma.TransactionClient,
  readLedger: LedgerReader,
  userId: string,
  id: string,
  movement: { amount: number; date: Date },
): Promise<void> {
  const envelope = await lockOpenEnvelope(tx, userId, id);
  await assertNotEmptiedAfter(tx, id, movement.date);
  await moveMoney(tx, envelope, "DEPOSIT", movement);
  await assertValidHistory(tx, id, readLedger);
}

/**
 * `amount` is what the user received: the tax on it, if any, leaves the
 * envelope as well. `everything` empties the envelope whatever it was
 * thought to hold, so someone closing one doesn't have to correct it first.
 */
export async function withdraw(
  tx: Prisma.TransactionClient,
  readLedger: LedgerReader,
  userId: string,
  id: string,
  movement: { amount: number; date: Date; everything: boolean },
): Promise<void> {
  const envelope = await lockOpenEnvelope(tx, userId, id);
  await moveMoney(tx, envelope, "WITHDRAWAL", movement);
  await assertValidHistory(tx, id, readLedger);
}

/** Corrects the total, before taxes, to `value`. The difference counts as yield. */
export async function setValue(
  tx: Prisma.TransactionClient,
  readLedger: LedgerReader,
  userId: string,
  id: string,
  { value, date }: { value: number; date: Date },
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  const { total } = await currentLedger(tx, id, readLedger);
  const difference = toCents(value) - total;
  if (difference === 0) return;
  await tx.envelopeEntry.create({
    data: {
      envelopeId: id,
      kind: "ADJUSTMENT",
      amount: difference / 100,
      date,
    },
  });
  await assertValidHistory(tx, id, readLedger);
}

export async function updateEntry(
  tx: Prisma.TransactionClient,
  readLedger: LedgerReader,
  userId: string,
  id: string,
  entryId: string,
  { amount, date }: { amount: number; date: Date },
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  const entry = await findEntry(tx, id, entryId);
  if (entry.kind === "ADJUSTMENT") throw entryNotEditable();
  // Correcting one that was already before it is fine: the money was there.
  if (entry.kind !== "WITHDRAWAL" && date < entry.date) {
    await assertNotEmptiedAfter(tx, id, date);
  }
  if (entry.everything) await assertNoDepositsBetween(tx, id, entry.date, date);

  await tx.envelopeEntry.update({
    where: { id: entryId },
    data: { amount: entry.kind === "WITHDRAWAL" ? -amount : amount, date },
  });
  // `updateMany`, since a starting amount has no transaction.
  await tx.transaction.updateMany({
    where: { userId, envelopeEntryId: entryId },
    data: { amount, date },
  });
  await assertValidHistory(tx, id, readLedger);
}

/** Moving the emptying of an envelope past a deposit would take that one too. */
async function assertNoDepositsBetween(
  tx: Prisma.TransactionClient,
  envelopeId: string,
  from: Date,
  to: Date,
): Promise<void> {
  const deposits = await tx.envelopeEntry.count({
    where: {
      envelopeId,
      kind: { in: ["STARTING", "DEPOSIT"] },
      date: { gt: from, lt: to },
    },
  });
  if (deposits > 0) throw emptiedLater();
}

/** The entry's transaction goes with it (`onDelete: Cascade`). */
export async function deleteEntry(
  tx: Prisma.TransactionClient,
  readLedger: LedgerReader,
  userId: string,
  id: string,
  entryId: string,
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  await findEntry(tx, id, entryId);
  await tx.envelopeEntry.delete({ where: { id: entryId } });
  await assertValidHistory(tx, id, readLedger);
}

async function findEntry(
  tx: Prisma.TransactionClient,
  envelopeId: string,
  entryId: string,
): Promise<EnvelopeEntry> {
  const entry = await tx.envelopeEntry.findFirst({
    where: { id: entryId, envelopeId },
  });
  if (!entry) throw entryNotFound();
  return entry;
}

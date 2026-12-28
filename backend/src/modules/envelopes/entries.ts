import type {
  Envelope,
  EnvelopeEntry,
  Prisma,
} from "../../generated/prisma/client.ts";
import { MAX_MONEY } from "../../http/schemas/common.ts";
import { ensureSystemCategory } from "../categories/ensure-system-category.ts";
import { toCents } from "../shared-expenses/split.ts";
import {
  entryNotEditable,
  entryNotFound,
  envelopeArchived,
  envelopeNotFound,
  envelopeTooLarge,
  insufficientFunds,
} from "./envelope-error.ts";
import { dailyExtremes } from "./ledger.ts";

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

export async function totalCents(
  tx: Prisma.TransactionClient,
  envelopeId: string,
): Promise<number> {
  const { _sum } = await tx.envelopeEntry.aggregate({
    where: { envelopeId },
    _sum: { amount: true },
  });
  return toCents(_sum.amount ?? 0);
}

/**
 * An envelope can't have held less than nothing on any day, not just today:
 * adding a withdrawal dated before the deposit it came from, or deleting a
 * deposit that was already spent, is refused.
 */
async function assertValidHistory(
  tx: Prisma.TransactionClient,
  envelopeId: string,
): Promise<void> {
  const days = await tx.envelopeEntry.groupBy({
    by: ["date"],
    where: { envelopeId },
    _sum: { amount: true },
    orderBy: { date: "asc" },
  });
  const { lowest, highest } = dailyExtremes(
    days.map((day) => toCents(day._sum.amount ?? 0)),
  );
  if (lowest < 0) throw insufficientFunds();
  // Correcting the total to zero is an entry of its whole size.
  if (highest > toCents(MAX_MONEY)) throw envelopeTooLarge();
}

/** Records a deposit or withdrawal, along with the transaction that shows it in the month. */
async function moveMoney(
  tx: Prisma.TransactionClient,
  envelope: Envelope,
  kind: "DEPOSIT" | "WITHDRAWAL",
  { amount, date }: { amount: number; date: Date },
): Promise<void> {
  const isDeposit = kind === "DEPOSIT";
  const entry = await tx.envelopeEntry.create({
    data: {
      envelopeId: envelope.id,
      kind,
      amount: isDeposit ? amount : -amount,
      date,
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
  userId: string,
  id: string,
  movement: { amount: number; date: Date },
): Promise<void> {
  const envelope = await lockOpenEnvelope(tx, userId, id);
  await moveMoney(tx, envelope, "DEPOSIT", movement);
  await assertValidHistory(tx, id);
}

/**
 * `everything` empties the envelope: `amount` is what actually arrived, and
 * whatever it differs from the total by is recorded as an adjustment. That
 * way someone closing an envelope doesn't have to correct its value first.
 */
export async function withdraw(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  {
    everything,
    ...movement
  }: { amount: number; date: Date; everything: boolean },
): Promise<void> {
  const envelope = await lockOpenEnvelope(tx, userId, id);
  if (everything) {
    const current = await totalCents(tx, id);
    // Otherwise this would invent a yield just to have something to take out.
    if (current === 0) throw insufficientFunds();
    await adjust(tx, id, toCents(movement.amount) - current, movement.date);
  }
  await moveMoney(tx, envelope, "WITHDRAWAL", movement);
  await assertValidHistory(tx, id);
}

/** Corrects the total to `value`. The difference is what the money yielded (or lost) since. */
export async function setValue(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  { value, date }: { value: number; date: Date },
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  await adjust(tx, id, toCents(value) - (await totalCents(tx, id)), date);
  await assertValidHistory(tx, id);
}

async function adjust(
  tx: Prisma.TransactionClient,
  envelopeId: string,
  cents: number,
  date: Date,
): Promise<void> {
  if (cents === 0) return;
  await tx.envelopeEntry.create({
    data: { envelopeId, kind: "ADJUSTMENT", amount: cents / 100, date },
  });
}

export async function updateEntry(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  entryId: string,
  { amount, date }: { amount: number; date: Date },
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  const entry = await findEntry(tx, id, entryId);
  if (entry.kind === "ADJUSTMENT") throw entryNotEditable();

  await tx.envelopeEntry.update({
    where: { id: entryId },
    data: { amount: entry.kind === "WITHDRAWAL" ? -amount : amount, date },
  });
  // `updateMany`, since a starting amount has no transaction.
  await tx.transaction.updateMany({
    where: { userId, envelopeEntryId: entryId },
    data: { amount, date },
  });
  await assertValidHistory(tx, id);
}

/** The entry's transaction goes with it (`onDelete: Cascade`). */
export async function deleteEntry(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  entryId: string,
): Promise<void> {
  await lockOpenEnvelope(tx, userId, id);
  await findEntry(tx, id, entryId);
  await tx.envelopeEntry.delete({ where: { id: entryId } });
  await assertValidHistory(tx, id);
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

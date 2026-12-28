import type { Envelope, Prisma } from "../../generated/prisma/client.ts";
import type { prisma } from "../../lib/prisma.ts";
import { todayInBrazil } from "./calendar.ts";
import { cdiRequiresBrl } from "./envelope-error.ts";

/** `effectiveFrom` of the rate an envelope is created with: it covers every deposit, including ones dated before the envelope existed here. */
export const RATE_START = new Date("1970-01-01");

/** The CDI is what money yields in reais, so it says nothing about another currency. */
export async function assertUsesBrl(
  client: Prisma.TransactionClient | typeof prisma,
  userId: string,
): Promise<void> {
  const user = await client.user.findUniqueOrThrow({
    where: { id: userId },
    select: { currency: true },
  });
  if (user.currency !== "BRL") throw cdiRequiresBrl();
}

/**
 * Changes how much of the CDI an envelope yields from today on. What it has
 * already yielded stays, except on the day it was created: then it's a typo
 * being fixed, so the new rate replaces the first one.
 */
export async function changeRate(
  tx: Prisma.TransactionClient,
  envelope: Envelope,
  cdiPercent: number | null,
): Promise<void> {
  const current = envelope.cdiPercent && Number(envelope.cdiPercent);
  if (current === cdiPercent) return;

  const today = todayInBrazil();
  const createdToday = todayInBrazil(envelope.createdAt) === today;
  const effectiveFrom = createdToday ? RATE_START : new Date(today);
  await tx.envelopeRate.upsert({
    where: {
      envelopeId_effectiveFrom: { envelopeId: envelope.id, effectiveFrom },
    },
    create: { envelopeId: envelope.id, effectiveFrom, cdiPercent },
    update: { cdiPercent },
  });
}

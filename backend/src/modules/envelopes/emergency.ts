import type { Prisma } from "../../generated/prisma/client.ts";
import { typicalSpending } from "../transactions/typical-spending.ts";
import { todayInBrazil } from "./calendar.ts";

/**
 * The envelope a user keeps for emergencies: at most one, and otherwise like
 * any other. It's about the user's own part, so in a shared envelope each
 * person marks theirs, and the others aren't told.
 */

/** Six months of spending is the usual advice for an emergency fund. */
const MONTHS_OF_SPENDING = 6;

/** Marking one takes the mark off whichever had it. */
export async function setEmergency(
  tx: Prisma.TransactionClient,
  userId: string,
  envelopeId: string,
  emergency: boolean,
): Promise<void> {
  if (emergency) {
    await tx.user.update({
      where: { id: userId },
      data: { emergencyEnvelopeId: envelopeId },
    });
    return;
  }
  // Another one may have it, which stays.
  await tx.user.updateMany({
    where: { id: userId, emergencyEnvelopeId: envelopeId },
    data: { emergencyEnvelopeId: null },
  });
}

/** A goal for someone about to start one. Undefined without enough history to know what they spend. */
export async function suggestedEmergencyGoal(
  userId: string,
): Promise<number | undefined> {
  const cents = await typicalSpending(userId, todayInBrazil().slice(0, 7));
  return cents === undefined ? undefined : (cents * MONTHS_OF_SPENDING) / 100;
}

import type { Prisma } from "../../generated/prisma/client.ts";
import type { NewPart } from "./schemas.ts";
import { INVESTMENT_TO_DB } from "./serialize.ts";
import { assertUsesBrl, RATE_START } from "./yield.ts";

/** The settings every new envelope has, whether it's a personal one or someone's part of a shared one. */
export async function newPartData(
  client: Parameters<typeof assertUsesBrl>[0],
  userId: string,
  { starting, yield: cdiYield, availableFrom }: NewPart,
) {
  if (cdiYield) await assertUsesBrl(client, userId);
  return {
    userId,
    availableFrom: availableFrom ? new Date(availableFrom) : undefined,
    entries: starting && {
      create: {
        kind: "STARTING",
        amount: starting.amount,
        date: new Date(starting.date),
      },
    },
    ...(cdiYield && {
      cdiPercent: cdiYield.cdiPercent,
      investment: INVESTMENT_TO_DB[cdiYield.investment],
      rates: {
        create: { effectiveFrom: RATE_START, cdiPercent: cdiYield.cdiPercent },
      },
    }),
  } satisfies Partial<Prisma.EnvelopeUncheckedCreateInput>;
}

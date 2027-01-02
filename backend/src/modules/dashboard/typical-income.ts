import { prisma } from "../../lib/prisma.ts";
import { toCents } from "../shared-expenses/split.ts";
import {
  centsByMonth,
  historyRange,
  typicalOf,
} from "../transactions/typical-spending.ts";

/**
 * What the user earns in a typical month, in cents. Undefined without enough
 * history. What friends pay back isn't income, and neither is money taken out
 * of an envelope.
 *
 * @param currentMonth - "YYYY-MM", left out since it isn't over
 */
export async function typicalIncome(
  userId: string,
  currentMonth: string,
): Promise<number | undefined> {
  const { start, end } = historyRange(currentMonth);
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      type: "INCOME",
      settledShareId: null,
      envelopeEntryId: null,
      date: { gte: start, lt: end },
    },
    select: { date: true, amount: true },
  });
  const byMonth = centsByMonth(
    rows.map(({ date, amount }) => ({
      date: date.toISOString(),
      cents: toCents(amount),
    })),
  );
  return typicalOf([...byMonth.values()]);
}

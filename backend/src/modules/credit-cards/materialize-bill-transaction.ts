import type {
  CreditCard,
  CreditCardBill,
  Prisma,
} from "../../generated/prisma/client.ts";
import { prisma } from "../../lib/prisma.ts";
import { ensureSystemCategory } from "../categories/ensure-system-category.ts";
import { getBillAmounts } from "./bill.ts";
import {
  cardSchedules,
  cycleDateFilter,
  schedulesInclude,
} from "./billing-cycle.ts";

/**
 * Creates (or, if one already exists for this bill, updates the amount of)
 * the read-only account-side Transaction representing this bill hitting the
 * balance — no `creditCardId`, linked back via `creditCardBillId` so it
 * only ever materializes once per bill (enforced by that column's unique
 * constraint; `upsert` makes this safe to call repeatedly).
 *
 * `date` only applies on first creation — once materialized, later calls
 * (e.g. paying a bill that was already auto-materialized at its due date)
 * only correct the `amount`, never move the date. This keeps the semantics
 * consistent: the money is presumed to have left the account on whichever
 * happened first, the due date or an explicit early payment, and that
 * moment doesn't change if the bill is later paid or re-paid.
 *
 * `description` is just the card's name — the frontend renders it inside
 * its own translated "<card> bill" label for any `readOnly` row.
 */
export async function materializeBillTransaction(
  client: Prisma.TransactionClient,
  params: {
    userId: string;
    card: Pick<CreditCard, "name">;
    bill: Pick<CreditCardBill, "id">;
    amount: number;
    date: Date;
  },
): Promise<void> {
  const { userId, card, bill, amount, date } = params;
  const categoryId = await ensureSystemCategory(
    client,
    userId,
    "creditCardBill",
  );

  await client.transaction.upsert({
    where: { creditCardBillId: bill.id },
    update: { amount },
    create: {
      userId,
      type: "EXPENSE",
      category: categoryId,
      description: card.name,
      amount,
      date,
      timing: "ONE_TIME",
      creditCardBillId: bill.id,
    },
  });
}

/**
 * Lazy catch-up for bills nobody explicitly paid: finds every bill across
 * the caller's cards whose due date has passed with no linked transaction
 * yet, and materializes each one dated at its real due date — not "now" —
 * so this is correct no matter how many days pass between the user's
 * visits. No cron/scheduled-job infra exists in this backend, so this runs
 * inline at the top of the read endpoints whose response depends on it
 * (`GET /transactions`, `GET /transactions/summary`) instead, the same
 * "compute on next read" pattern already used for recurring transactions
 * (see `transactions/materialize-recurring-occurrences.ts`).
 *
 * Both of those endpoints call this for the same user, and the Monthly
 * page's RSC streaming fetches each section's data independently, so two
 * calls can genuinely race on separate connections. The insert skips rows
 * whose `creditCardBillId` already exists, so whichever call loses the race
 * is a no-op — both would have computed the same amount for the same bill.
 *
 * Bills whose computed amount is zero (no purchases in the cycle) are
 * skipped — an empty billing cycle shouldn't create a phantom expense.
 *
 * Query count doesn't grow with the number of overdue bills: one lookup,
 * then (only if anything is overdue) one amount query per card, one
 * category lookup (plus an insert the first time), and one insert.
 */
export async function materializeOverdueBills(
  userId: string,
  now = new Date(),
): Promise<void> {
  const overdueBills = await prisma.creditCardBill.findMany({
    where: {
      creditCard: { userId },
      paidAt: null,
      dueDate: { lte: now },
      transaction: null,
    },
    include: { creditCard: { include: schedulesInclude } },
  });
  if (overdueBills.length === 0) return;

  const billsByCard = Map.groupBy(overdueBills, (bill) => bill.creditCardId);
  const amountByBillId = new Map<string, number>();
  await Promise.all(
    [...billsByCard].map(async ([creditCardId, bills]) => {
      const [first] = bills;
      if (!first) return;
      const schedules = cardSchedules(first.creditCard);
      const amounts = await getBillAmounts(
        creditCardId,
        bills.map((bill) => cycleDateFilter(schedules, bill.cycleMonth)),
      );
      bills.forEach((bill, i) => {
        amountByBillId.set(bill.id, amounts[i] ?? 0);
      });
    }),
  );

  const billsWithAmount = overdueBills.filter(
    (bill) => (amountByBillId.get(bill.id) ?? 0) !== 0,
  );
  if (billsWithAmount.length === 0) return;

  const categoryId = await ensureSystemCategory(
    prisma,
    userId,
    "creditCardBill",
  );

  await prisma.transaction.createMany({
    data: billsWithAmount.map((bill) => ({
      userId,
      type: "EXPENSE" as const,
      category: categoryId,
      description: bill.creditCard.name,
      amount: amountByBillId.get(bill.id) ?? 0,
      date: bill.dueDate,
      timing: "ONE_TIME" as const,
      creditCardBillId: bill.id,
    })),
    skipDuplicates: true,
  });
}

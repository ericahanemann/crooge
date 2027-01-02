import { prisma } from "../../lib/prisma.ts";
import { availableCredit, sumByWindow } from "../credit-cards/bill.ts";
import {
  type CardSchedule,
  cardSchedules,
  cycleDateFilter,
  getCycleForDate,
  schedulesInclude,
} from "../credit-cards/billing-cycle.ts";
import { daysBetween, isoDate } from "../envelopes/calendar.ts";

/** With less of its limit left than this, a card isn't one to buy with. */
const MIN_SHARE_OF_LIMIT = 0.05;
/** Further away than this, nobody waits for a bill to close. */
const CLOSES_SOON_DAYS = 5;

/** How long a purchase can wait to be paid. Dates are "YYYY-MM-DD". */
interface CardTerm {
  id: string;
  name: string;
  dueDate: string;
  daysToPay: number;
}

export interface BestCard {
  /** What buying today gives on each card, the longest first. */
  cards: CardTerm[];
  /** When the answer changes: from that day, this card gives the longest time. */
  next: { name: string; from: string; daysToPay: number };
}

/**
 * Which card gives the longest time to pay for something bought today.
 *
 * With a single card to choose from there's nothing to compare, so it's only
 * worth saying when waiting a few days for its bill to close gives another
 * month.
 *
 * @param cards - the ones with credit left
 */
export function bestCard(
  cards: { id: string; name: string; schedules: CardSchedule[] }[],
  today: string,
): BestCard | undefined {
  const termOn = (schedules: CardSchedule[], date: Date) => {
    const { dueDate, closingDate } = getCycleForDate(schedules, date);
    return {
      closingDate,
      dueDate: isoDate(dueDate),
      daysToPay: daysBetween(isoDate(date), isoDate(dueDate)),
    };
  };

  const options = cards
    .map(({ id, name, schedules }) => {
      const { closingDate, ...now } = termOn(schedules, new Date(today));
      // What's bought on the closing day is already on the next bill.
      const { daysToPay } = termOn(schedules, closingDate);
      return {
        term: { id, name, ...now },
        next: { name, from: isoDate(closingDate), daysToPay },
      };
    })
    .sort((a, b) => b.term.daysToPay - a.term.daysToPay);

  const [best] = options;
  if (!best) return undefined;
  const isOnlyCard = options.length === 1;
  const daysToClose = daysBetween(today, best.next.from);
  if (isOnlyCard && daysToClose > CLOSES_SOON_DAYS) return undefined;

  // The best one's own closing always beats it, so there's always a next.
  const [next = best.next] = options
    .map((option) => option.next)
    .filter(
      ({ from, daysToPay }) => daysToPay > daysBetween(from, best.term.dueDate),
    )
    .sort((a, b) => a.from.localeCompare(b.from) || b.daysToPay - a.daysToPay);
  return { cards: options.map(({ term }) => term), next };
}

/** `bestCard` for a user, in three queries however many cards there are. */
export async function loadBestCard(
  userId: string,
  today: string,
): Promise<BestCard | undefined> {
  const rows = await prisma.creditCard.findMany({
    where: { userId, archivedAt: null },
    orderBy: { createdAt: "asc" },
    include: schedulesInclude,
  });
  if (rows.length === 0) return undefined;

  const cards = rows.map((card) => {
    const schedules = cardSchedules(card);
    const { cycleMonth } = getCycleForDate(schedules, new Date(today));
    return {
      card,
      schedules,
      cycleMonth,
      window: cycleDateFilter(schedules, cycleMonth),
    };
  });
  const [bills, purchases] = await Promise.all([
    prisma.creditCardBill.findMany({
      where: {
        OR: cards.map(({ card, cycleMonth }) => ({
          creditCardId: card.id,
          cycleMonth,
        })),
      },
      select: { creditCardId: true, paidAt: true },
    }),
    prisma.transaction.findMany({
      where: {
        OR: cards.map(({ card, window }) => ({
          creditCardId: card.id,
          date: window,
        })),
      },
      select: { creditCardId: true, date: true, amount: true },
    }),
  ]);

  const usable = cards.filter(({ card, window }) => {
    const [spent = 0] = sumByWindow(
      purchases.filter(({ creditCardId }) => creditCardId === card.id),
      [window],
    );
    const bill = bills.find(({ creditCardId }) => creditCardId === card.id);
    const available = availableCredit(card.limit, bill ?? null, spent);
    return available >= Number(card.limit) * MIN_SHARE_OF_LIMIT;
  });
  return bestCard(
    usable.map(({ card: { id, name }, schedules }) => ({
      id,
      name,
      schedules,
    })),
    today,
  );
}

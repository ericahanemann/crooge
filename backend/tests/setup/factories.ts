import { hash } from "@node-rs/argon2";
import {
  cardSchedules,
  getCycleForDate,
} from "../../src/modules/credit-cards/billing-cycle.ts";
import { businessDays } from "../../src/modules/envelopes/calendar.ts";
import { prisma } from "./test-db.ts";

/**
 * A password that would also pass `register-user.ts`'s complexity rule, for
 * tests that log in with it afterward. A plain literal, deliberately — it
 * only ever authenticates against a disposable Testcontainers Postgres that
 * doesn't exist outside the test run, so there's no real credential here to
 * protect. GitGuardian's PR check still flags it (its "Generic Password"
 * detector triggers on the password-context *shape*, not on whether the
 * value is guessable or secret) — resolved as a false positive/test
 * credential in the GitGuardian dashboard rather than obscured in code.
 */
export const TEST_USER_PASSWORD = "correct-horse-battery-1!";

export async function createTestUser(
  overrides: {
    name?: string;
    email?: string;
    password?: string;
    currency?: "BRL" | "USD" | "EUR";
  } = {},
) {
  const password = overrides.password ?? TEST_USER_PASSWORD;
  return prisma.user.create({
    data: {
      name: overrides.name ?? "Test User",
      email: overrides.email ?? `user-${crypto.randomUUID()}@example.test`,
      password: await hash(password),
      currency: overrides.currency,
    },
  });
}

export async function createTestCategory(
  userId: string,
  overrides: {
    kind?: "EXPENSE" | "INCOME";
    label?: string;
    icon?: string;
    isFallback?: boolean;
    isSystem?: boolean;
  } = {},
) {
  return prisma.category.create({
    data: {
      userId,
      kind: overrides.kind ?? "EXPENSE",
      label: overrides.label ?? `Category ${crypto.randomUUID()}`,
      icon: overrides.icon ?? "tag",
      isFallback: overrides.isFallback ?? false,
      isSystem: overrides.isSystem ?? false,
    },
  });
}

export async function createTestCreditCard(
  userId: string,
  overrides: {
    name?: string;
    brand?: "VISA" | "MASTERCARD" | "AMEX" | "ELO";
    limit?: number;
    closingDay?: number;
    dueDay?: number;
    archivedAt?: Date | null;
  } = {},
) {
  return prisma.creditCard.create({
    data: {
      userId,
      name: overrides.name ?? "Test Card",
      brand: overrides.brand ?? "VISA",
      limit: overrides.limit ?? 1000,
      closingDay: overrides.closingDay ?? 10,
      dueDay: overrides.dueDay ?? 20,
      archivedAt: overrides.archivedAt ?? null,
    },
  });
}

/**
 * Creates a card plus one explicit `CreditCardBill` row for a given cycle —
 * for tests that need direct control over `paidAt`/`cycleMonth`/dates
 * (archiving-with-paid-bill, double-payment, bill pagination/status). For
 * plain "reduce available credit" scenarios, prefer a card plus
 * `createTestTransaction({ creditCardId })` instead — `getAvailableCredit`
 * computes from transactions, not from this row's stored fields.
 */
export async function createTestCreditCardWithBill(
  userId: string,
  overrides: {
    card?: Parameters<typeof createTestCreditCard>[1];
    cycleMonth?: string;
    closingDate?: Date;
    dueDate?: Date;
    paidAt?: Date | null;
    paidAmount?: number | null;
  } = {},
) {
  const card = await createTestCreditCard(userId, overrides.card);
  const defaultCycle = getCycleForDate(cardSchedules(card), new Date());

  const bill = await prisma.creditCardBill.create({
    data: {
      creditCardId: card.id,
      cycleMonth: overrides.cycleMonth ?? defaultCycle.cycleMonth,
      closingDate: overrides.closingDate ?? defaultCycle.closingDate,
      dueDate: overrides.dueDate ?? defaultCycle.dueDate,
      paidAt: overrides.paidAt ?? null,
      paidAmount: overrides.paidAmount ?? null,
    },
  });

  return { card, bill };
}

export async function createTestTransaction(
  userId: string,
  overrides: {
    type?: "INCOME" | "EXPENSE";
    category?: string;
    description?: string;
    amount?: number;
    date?: Date;
    timing?: "ONE_TIME" | "INSTALLMENT" | "RECURRING";
    paymentMethod?: "DEBIT_PIX" | "CREDIT" | null;
    creditCardId?: string | null;
    creditCardBillId?: string | null;
    groupId?: string | null;
    installmentCurrent?: number | null;
    installmentTotal?: number | null;
    recurringSeriesId?: string | null;
    settledShareId?: string | null;
  } = {},
) {
  return prisma.transaction.create({
    data: {
      userId,
      type: overrides.type ?? "EXPENSE",
      category: overrides.category ?? "uncategorized",
      description: overrides.description ?? "Test transaction",
      amount: overrides.amount ?? 100,
      date: overrides.date ?? new Date(),
      timing: overrides.timing ?? "ONE_TIME",
      paymentMethod: overrides.paymentMethod ?? null,
      creditCardId: overrides.creditCardId ?? null,
      creditCardBillId: overrides.creditCardBillId ?? null,
      groupId: overrides.groupId ?? null,
      installmentCurrent: overrides.installmentCurrent ?? null,
      installmentTotal: overrides.installmentTotal ?? null,
      recurringSeriesId: overrides.recurringSeriesId ?? null,
      settledShareId: overrides.settledShareId ?? null,
    },
  });
}

export async function createTestFriendship(
  requesterId: string,
  addresseeId: string,
  overrides: { status?: "PENDING" | "ACCEPTED" } = {},
) {
  return prisma.friendship.create({
    data: {
      requesterId,
      addresseeId,
      status: overrides.status ?? "PENDING",
    },
  });
}

/** One friend's share of an existing expense row, copying the expense's own fields the way the API does. */
export async function createTestSharedExpense(
  expense: {
    id: string;
    userId: string;
    description: string;
    date: Date;
    amount: { toString(): string };
  },
  friendId: string,
  overrides: {
    amount?: number;
    status?: "PENDING" | "DECLINED" | "PAID";
    settledBy?: "OWNER" | "FRIEND" | null;
    expensePromptOpen?: boolean;
    seriesId?: string;
    currency?: string;
  } = {},
) {
  const status = overrides.status ?? "PENDING";
  return prisma.sharedExpense.create({
    data: {
      ownerId: expense.userId,
      friendId,
      transactionId: expense.id,
      description: expense.description,
      date: expense.date,
      totalAmount: Number(expense.amount),
      amount: overrides.amount ?? Number(expense.amount) / 2,
      currency: overrides.currency ?? "BRL",
      status,
      settledBy: overrides.settledBy ?? (status === "PAID" ? "FRIEND" : null),
      seriesId: overrides.seriesId,
      expensePromptOpen: overrides.expensePromptOpen,
    },
  });
}

/** Two friends and a R$200 dinner, of which the friend owes R$100. */
export async function createTestSharedDinner(
  overrides: Parameters<typeof createTestSharedExpense>[2] & {
    date?: string;
  } = {},
) {
  const { date, ...share } = overrides;
  const owner = await createTestUser({ name: "Olga" });
  const friend = await createTestUser({ name: "Bia" });
  await createTestFriendship(owner.id, friend.id, { status: "ACCEPTED" });
  const expense = await createTestTransaction(owner.id, {
    description: "Dinner",
    amount: 200,
    date: new Date(date ?? "2026-05-13"),
    paymentMethod: "DEBIT_PIX",
  });
  return {
    owner,
    friend,
    expense,
    share: await createTestSharedExpense(expense, friend.id, {
      amount: 100,
      ...share,
    }),
  };
}

/** Like `createTestSharedDinner`, for R$300 in 3 installments starting on 2026-05-13, R$50 owed on each. */
export async function createTestSharedInstallments(
  overrides: Parameters<typeof createTestSharedExpense>[2] = {},
) {
  const owner = await createTestUser({ name: "Olga" });
  const friend = await createTestUser({ name: "Bia" });
  await createTestFriendship(owner.id, friend.id, { status: "ACCEPTED" });
  const { transactions } = await createTestInstallmentGroup(owner.id, {
    startDate: new Date("2026-05-13"),
  });
  const seriesId = crypto.randomUUID();
  const shares = [];
  for (const transaction of transactions) {
    shares.push(
      await createTestSharedExpense(transaction, friend.id, {
        amount: 50,
        seriesId,
        ...overrides,
      }),
    );
  }
  return { owner, friend, transactions, shares };
}

function addMonthsUTC(date: Date, months: number): Date {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + months,
      date.getUTCDate(),
    ),
  );
}

/** Builds N installment rows sharing one groupId, for delete-cascade tests. */
export async function createTestInstallmentGroup(
  userId: string,
  overrides: {
    count?: number;
    totalAmount?: number;
    startDate?: Date;
    category?: string;
    creditCardId?: string | null;
    paymentMethod?: "DEBIT_PIX" | "CREDIT" | null;
  } = {},
) {
  const count = overrides.count ?? 3;
  const totalAmount = overrides.totalAmount ?? 300;
  const startDate = overrides.startDate ?? new Date();
  const groupId = crypto.randomUUID();

  const transactions = [];
  for (let i = 0; i < count; i++) {
    transactions.push(
      await createTestTransaction(userId, {
        timing: "INSTALLMENT",
        groupId,
        installmentCurrent: i + 1,
        installmentTotal: count,
        amount: totalAmount / count,
        date: addMonthsUTC(startDate, i),
        category: overrides.category ?? "uncategorized",
        creditCardId: overrides.creditCardId ?? null,
        paymentMethod: overrides.paymentMethod ?? null,
      }),
    );
  }

  return { groupId, transactions };
}

/** Builds a RecurringSeries plus (by default) its first materialized occurrence, for delete/materialize tests. */
export async function createTestRecurringSeries(
  userId: string,
  overrides: {
    category?: string;
    description?: string;
    amount?: number;
    frequency?: "MONTHLY" | "ANNUAL";
    paymentMethod?: "DEBIT_PIX" | "CREDIT" | null;
    creditCardId?: string | null;
    startDate?: Date;
    endDate?: Date | null;
    materializeFirstOccurrence?: boolean;
  } = {},
) {
  const series = await prisma.recurringSeries.create({
    data: {
      userId,
      category: overrides.category ?? "uncategorized",
      description: overrides.description ?? "Test recurring",
      amount: overrides.amount ?? 50,
      frequency: overrides.frequency ?? "MONTHLY",
      paymentMethod: overrides.paymentMethod ?? "DEBIT_PIX",
      creditCardId: overrides.creditCardId ?? null,
      startDate: overrides.startDate ?? new Date(),
      endDate: overrides.endDate ?? null,
    },
  });

  let transaction = null;
  if (overrides.materializeFirstOccurrence ?? true) {
    transaction = await createTestTransaction(userId, {
      timing: "RECURRING",
      recurringSeriesId: series.id,
      date: series.startDate,
      amount: Number(series.amount),
      category: series.category,
      paymentMethod: series.paymentMethod,
      creditCardId: series.creditCardId,
    });
  }

  return { series, transaction };
}

/** An envelope with its entries, given signed and as "YYYY-MM-DD". Only for state the API can't be asked to create: no month transactions come with it. */
export async function createTestEnvelope(
  userId: string,
  overrides: {
    name?: string;
    archivedAt?: Date | null;
    entries?: {
      kind: "STARTING" | "DEPOSIT" | "WITHDRAWAL" | "ADJUSTMENT";
      amount: number;
      date: string;
    }[];
  } = {},
) {
  return prisma.envelope.create({
    data: {
      userId,
      name: overrides.name ?? "Trip",
      archivedAt: overrides.archivedAt ?? null,
      entries: {
        create: overrides.entries?.map((entry) => ({
          ...entry,
          date: new Date(entry.date),
        })),
      },
    },
    include: { entries: true },
  });
}

/** The same CDI for every business day from `from` up to `until`, not included. */
export async function createTestCdiRates(
  from: string,
  until: string,
  rate = 0.05,
) {
  await prisma.cdiRate.createMany({
    data: businessDays(from, until).map((date) => ({
      date: new Date(date),
      rate,
    })),
  });
}

/** Two friends with a "Trip" envelope between them: Olga started it, and Bia joined. */
export async function createTestSharedEnvelope(
  overrides: {
    olga?: Parameters<typeof createTestEnvelope>[1];
    bia?: Parameters<typeof createTestEnvelope>[1];
    /** The day both of them joined. */
    since?: string;
  } = {},
) {
  const since = new Date(`${overrides.since ?? "2026-03-01"}T12:00:00Z`);
  const olga = await createTestUser({ name: "Olga" });
  const bia = await createTestUser({ name: "Bia" });
  await createTestFriendship(olga.id, bia.id, { status: "ACCEPTED" });
  const shared = await prisma.sharedEnvelope.create({
    data: { name: "Trip", managerId: olga.id, createdAt: since },
  });
  const join = async (
    user: typeof olga,
    part: Parameters<typeof createTestEnvelope>[1],
    joinedAt: Date,
  ) => {
    const { id } = await createTestEnvelope(user.id, part);
    return prisma.envelope.update({
      where: { id },
      data: { sharedEnvelopeId: shared.id, joinedAt },
    });
  };
  return {
    olga,
    bia,
    shared,
    olgaPart: await join(olga, overrides.olga, since),
    biaPart: await join(bia, overrides.bia, new Date(since.getTime() + 60_000)),
  };
}

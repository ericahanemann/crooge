import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { app } from "../../../src/app.ts";
import {
  createTestCreditCard,
  createTestEnvelope,
  createTestInstallmentGroup,
  createTestRecurringSeries,
  createTestSharedEnvelope,
  createTestSharedExpense,
  createTestTransaction,
  createTestUser,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

function as(userId: string) {
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
  return (method: "GET" | "POST", path: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, headers, payload });
}

async function read(userId: string, path: string) {
  const response = await as(userId)("GET", path);
  expect(response.statusCode).toBe(200);
  return response.json();
}

const commitments = (userId: string) => read(userId, "/dashboard/commitments");
const insights = (userId: string) => read(userId, "/dashboard/insights");

type Transaction = NonNullable<Parameters<typeof createTestTransaction>[1]>;

const spend = (
  userId: string,
  date: string,
  amount: number,
  rest: Transaction = {},
) => createTestTransaction(userId, { ...rest, amount, date: new Date(date) });

const earn = (userId: string, date: string, amount: number) =>
  spend(userId, date, amount, { type: "INCOME" });

const PAST_MONTHS = ["2026-09", "2026-10", "2026-11"];

/** The same expense in each of the three months before this one. */
async function spendMonthly(
  userId: string,
  day: string,
  amount: number,
  rest?: Transaction,
) {
  for (const month of PAST_MONTHS) {
    await spend(userId, `${month}-${day}`, amount, rest);
  }
}

const markEmergency = (userId: string, emergencyEnvelopeId: string) =>
  prisma.user.update({
    where: { id: userId },
    data: { emergencyEnvelopeId },
  });

describe("the dashboard", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["commitments", "insights"])(
    "only answers someone signed in (%s)",
    async (part) => {
      const response = await app.inject({
        method: "GET",
        url: `/api/v1/dashboard/${part}`,
      });
      expect(response.statusCode).toBe(401);
    },
  );

  it("has nothing for someone new", async () => {
    const user = await createTestUser();

    const nothing = { total: 0, recurring: 0, cardBills: 0, installments: 0 };
    expect(await commitments(user.id)).toEqual({
      hasExpenses: false,
      months: [
        { month: "2026-12", ...nothing },
        { month: "2027-01", ...nothing },
        { month: "2027-02", ...nothing },
        { month: "2027-03", ...nothing },
        { month: "2027-04", ...nothing },
        { month: "2027-05", ...nothing },
      ],
    });
    expect(await insights(user.id)).toEqual({ offUsual: [], recurring: [] });
  });

  it("never uses anyone else's data", async () => {
    const other = await createTestUser();
    const card = await createTestCreditCard(other.id);
    await createTestCreditCard(other.id);
    await spendMonthly(other.id, "02", 100);
    await spend(other.id, "2026-12-02", 50, { creditCardId: card.id });
    await spend(other.id, "2026-12-03", 90);
    for (const month of PAST_MONTHS) {
      await earn(other.id, `${month}-05`, 1000);
    }
    await createTestRecurringSeries(other.id);
    await createTestInstallmentGroup(other.id);
    const { id } = await createTestEnvelope(other.id, {
      entries: [
        { kind: "DEPOSIT", amount: 10, date: "2026-12-01" },
        { kind: "ADJUSTMENT", amount: 100, date: "2026-12-02" },
      ],
    });
    await markEmergency(other.id, id);
    const user = await createTestUser();

    const { hasExpenses, months, ...rest } = await commitments(user.id);
    expect(hasExpenses).toBe(false);
    expect(months.every(({ total }: { total: number }) => total === 0)).toBe(
      true,
    );
    expect(rest).toEqual({});
    expect(await insights(user.id)).toEqual({ offUsual: [], recurring: [] });
  });

  describe("commitments", () => {
    it("adds up recurring expenses, card bills and installments, month by month", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 20,
        dueDay: 10,
      });
      await createTestRecurringSeries(user.id, {
        amount: 1800,
        startDate: new Date("2026-03-05"),
      });
      await createTestRecurringSeries(user.id, {
        amount: 30,
        creditCardId: card.id,
        paymentMethod: "CREDIT",
        startDate: new Date("2026-12-01"),
      });
      await spend(user.id, "2026-12-02", 70.55, { creditCardId: card.id });
      await createTestInstallmentGroup(user.id, {
        count: 2,
        totalAmount: 480,
        startDate: new Date("2026-12-08"),
      });

      const { hasExpenses, months, release } = await commitments(user.id);
      expect(hasExpenses).toBe(true);
      expect(months.slice(0, 4)).toEqual([
        {
          month: "2026-12",
          total: 2040,
          recurring: 1800,
          cardBills: 0,
          installments: 240,
        },
        {
          month: "2027-01",
          total: 2140.55,
          recurring: 1800,
          cardBills: 100.55,
          installments: 240,
        },
        {
          month: "2027-02",
          total: 1830,
          recurring: 1800,
          cardBills: 30,
          installments: 0,
        },
        {
          month: "2027-03",
          total: 1830,
          recurring: 1800,
          cardBills: 30,
          installments: 0,
        },
      ]);
      expect(release).toEqual({
        month: "2027-02",
        amount: 240,
        descriptions: ["Test transaction"],
      });
    });

    it("doesn't create the months ahead just by looking at them", async () => {
      const user = await createTestUser();
      await createTestRecurringSeries(user.id, {
        startDate: new Date("2026-12-01"),
      });
      await commitments(user.id);
      expect(
        await prisma.transaction.count({ where: { userId: user.id } }),
      ).toBe(1);
    });

    it("counts a bill once after it's paid ahead of time, in the month it was paid", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const card = await createTestCreditCard(user.id, {
        closingDay: 20,
        dueDay: 10,
      });
      const bought = await request("POST", "/transactions", {
        type: "expense",
        description: "Shoes",
        amount: 100,
        date: "2026-12-02",
        category: "other",
        paymentMethod: "credit",
        creditCardId: card.id,
      });
      expect(bought.statusCode).toBe(201);
      const bills = async () =>
        (await commitments(user.id)).months.map(
          (month: { cardBills: number }) => month.cardBills,
        );
      expect(await bills()).toEqual([0, 100, 0, 0, 0, 0]);

      const paid = await request(
        "POST",
        `/credit-cards/${card.id}/bills/2026-12/pay`,
        {},
      );
      expect(paid.statusCode).toBe(200);
      expect(await bills()).toEqual([100, 0, 0, 0, 0, 0]);
    });

    it("still counts the installments on an archived card", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 20,
        dueDay: 10,
        archivedAt: new Date("2026-12-10"),
      });
      await createTestInstallmentGroup(user.id, {
        creditCardId: card.id,
        startDate: new Date("2026-12-02"),
      });
      const { months } = await commitments(user.id);
      expect(
        months.map((month: { cardBills: number }) => month.cardBills),
      ).toEqual([0, 100, 100, 100, 0, 0]);
    });

    it("uses the full amount of what's shared, since that's what leaves the account", async () => {
      const user = await createTestUser();
      const friend = await createTestUser();
      const { transactions } = await createTestInstallmentGroup(user.id, {
        startDate: new Date("2026-12-02"),
      });
      for (const transaction of transactions) {
        await createTestSharedExpense(transaction, friend.id, { amount: 50 });
      }
      expect((await commitments(user.id)).months[0].total).toBe(100);
    });

    it("doesn't take the repayments and withdrawals for income", async () => {
      const user = await createTestUser();
      const friend = await createTestUser();
      const { id } = await createTestEnvelope(user.id);
      const request = as(user.id);
      for (const month of PAST_MONTHS) {
        await earn(user.id, `${month}-05`, 5000);
        const dinner = await spend(user.id, `${month}-06`, 200);
        const share = await createTestSharedExpense(dinner, friend.id, {
          status: "PAID",
        });
        await spend(user.id, `${month}-07`, 100, {
          type: "INCOME",
          settledShareId: share.id,
        });
        for (const kind of ["deposit", "withdrawal"]) {
          const entry = await request("POST", `/envelopes/${id}/entries`, {
            kind,
            amount: 300,
            date: `${month}-08`,
          });
          expect(entry.statusCode).toBe(204);
        }
      }
      // This month isn't over, so it says nothing about a typical one.
      await earn(user.id, "2026-12-05", 90_000);

      expect((await commitments(user.id)).typicalIncome).toBe(5000);
    });

    it("doesn't know the typical income before three months of it", async () => {
      const user = await createTestUser();
      await earn(user.id, "2026-10-05", 5000);
      await earn(user.id, "2026-11-05", 5000);
      expect(await commitments(user.id)).not.toHaveProperty("typicalIncome");
    });

    it("doesn't take money put into an envelope for an expense", async () => {
      const user = await createTestUser();
      const { id } = await createTestEnvelope(user.id);
      await as(user.id)("POST", `/envelopes/${id}/entries`, {
        kind: "deposit",
        amount: 300,
        date: "2026-12-08",
      });
      expect((await commitments(user.id)).hasExpenses).toBe(false);
    });

    it("starts in the month it is in Brazil", async () => {
      vi.setSystemTime(new Date("2027-01-01T01:00:00Z"));
      const user = await createTestUser();
      expect((await commitments(user.id)).months[0].month).toBe("2026-12");
    });
  });

  describe("insights", () => {
    it("says what the emergency fund has and what a typical month costs", async () => {
      const user = await createTestUser();
      await spendMonthly(user.id, "02", 800);
      const { id } = await createTestEnvelope(user.id, {
        entries: [{ kind: "DEPOSIT", amount: 2000, date: "2026-10-01" }],
      });
      await createTestEnvelope(user.id, {
        entries: [{ kind: "DEPOSIT", amount: 7000, date: "2026-10-01" }],
      });
      expect(await insights(user.id)).not.toHaveProperty("emergencyFund");

      await markEmergency(user.id, id);
      await prisma.envelope.update({
        where: { id },
        data: { goalAmount: 4800 },
      });
      expect((await insights(user.id)).emergencyFund).toEqual({
        available: 2000,
        goal: 4800,
        typicalSpending: 800,
      });
    });

    it("only counts the user's part of a shared emergency fund, next to no goal", async () => {
      const { olga, olgaPart, shared } = await createTestSharedEnvelope({
        olga: {
          entries: [{ kind: "DEPOSIT", amount: 300, date: "2026-10-01" }],
        },
        bia: {
          entries: [{ kind: "DEPOSIT", amount: 900, date: "2026-10-01" }],
        },
      });
      await prisma.sharedEnvelope.update({
        where: { id: shared.id },
        data: { goalAmount: 5000 },
      });
      await markEmergency(olga.id, olgaPart.id);
      expect((await insights(olga.id)).emergencyFund).toEqual({
        available: 300,
      });
    });

    it("compares the cards that have credit left", async () => {
      const user = await createTestUser();
      await createTestCreditCard(user.id, {
        name: "Nubank",
        closingDay: 20,
        dueDay: 27,
      });
      await createTestCreditCard(user.id, {
        name: "Inter",
        closingDay: 10,
        dueDay: 17,
      });
      await createTestCreditCard(user.id, {
        name: "Archived",
        closingDay: 13,
        dueDay: 12,
        archivedAt: new Date("2026-12-01"),
      });
      const full = await createTestCreditCard(user.id, {
        name: "Full",
        limit: 1000,
        closingDay: 13,
        dueDay: 12,
      });
      await spend(user.id, "2026-12-13", 960, { creditCardId: full.id });

      const { bestCard } = await insights(user.id);
      expect(bestCard.cards).toEqual([
        {
          id: expect.any(String),
          name: "Inter",
          dueDate: "2027-01-17",
          daysToPay: 34,
        },
        {
          id: expect.any(String),
          name: "Nubank",
          dueDate: "2026-12-27",
          daysToPay: 13,
        },
      ]);
      expect(bestCard.next).toEqual({
        name: "Nubank",
        from: "2026-12-20",
        daysToPay: 38,
      });
    });

    it("counts a card whose open bill is already paid as having all its credit", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        limit: 1000,
        closingDay: 16,
        dueDay: 27,
      });
      await spend(user.id, "2026-12-13", 1000, { creditCardId: card.id });
      expect(await insights(user.id)).not.toHaveProperty("bestCard");

      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: "2026-12",
          closingDate: new Date("2026-12-16"),
          dueDate: new Date("2026-12-27"),
          paidAt: new Date("2026-12-14"),
          paidAmount: 1000,
        },
      });
      expect((await insights(user.id)).bestCard.cards).toHaveLength(1);
    });

    it("compares each category with the usual by this day, a card purchase on the day it was made", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 20,
        dueDay: 10,
      });
      await spendMonthly(user.id, "10", 100, { category: "food" });
      await spendMonthly(user.id, "20", 900, { category: "food" });
      await spendMonthly(user.id, "03", 500, { category: "health" });
      await spend(user.id, "2026-12-12", 400, {
        category: "food",
        creditCardId: card.id,
      });
      await spend(user.id, "2026-12-03", 500, { category: "health" });
      // Written down already, but it hasn't happened.
      await spend(user.id, "2026-12-28", 700, { category: "food" });

      expect((await insights(user.id)).offUsual).toEqual([
        { category: "food", amount: 400, usual: 100 },
      ]);

      vi.setSystemTime(new Date("2026-12-07T12:00:00Z"));
      expect((await insights(user.id)).offUsual).toEqual([]);
    });

    it("only counts the user's part of shared expenses, and all of a declined one", async () => {
      const user = await createTestUser();
      const friend = await createTestUser();
      await spendMonthly(user.id, "10", 100, { category: "food" });
      const dinner = await spend(user.id, "2026-12-10", 200, {
        category: "food",
      });
      const share = await createTestSharedExpense(dinner, friend.id, {
        amount: 100,
      });
      expect((await insights(user.id)).offUsual).toEqual([]);

      await prisma.sharedExpense.update({
        where: { id: share.id },
        data: { status: "DECLINED" },
      });
      expect((await insights(user.id)).offUsual).toEqual([
        { category: "food", amount: 200, usual: 100 },
      ]);
    });

    it("lists what recurring expenses cost a year, without the cancelled ones", async () => {
      const user = await createTestUser();
      const startDate = new Date("2026-02-10");
      await createTestRecurringSeries(user.id, {
        description: "Domain",
        amount: 120,
        frequency: "ANNUAL",
        startDate,
      });
      await createTestRecurringSeries(user.id, {
        description: "Music",
        amount: 21.9,
        startDate,
      });
      await createTestRecurringSeries(user.id, {
        description: "Gym",
        amount: 90,
        startDate,
        endDate: new Date("2026-12-10"),
      });
      expect((await insights(user.id)).recurring).toEqual([
        { id: expect.any(String), description: "Music", yearlyCost: 262.8 },
        {
          id: expect.any(String),
          description: "Domain",
          yearlyCost: 120,
          nextDate: "2027-02-10",
        },
      ]);
    });

    it("says what the envelopes made this month and what that pays for", async () => {
      const user = await createTestUser();
      await createTestRecurringSeries(user.id, {
        description: "Music",
        amount: 20,
      });
      await createTestEnvelope(user.id, {
        entries: [
          { kind: "DEPOSIT", amount: 1000, date: "2026-10-01" },
          { kind: "ADJUSTMENT", amount: 50, date: "2026-11-30" },
          { kind: "ADJUSTMENT", amount: 30, date: "2026-12-01" },
        ],
      });
      const loss = await createTestEnvelope(user.id, {
        entries: [
          { kind: "DEPOSIT", amount: 1000, date: "2026-10-01" },
          { kind: "ADJUSTMENT", amount: -5, date: "2026-12-01" },
        ],
      });
      expect((await insights(user.id)).monthYield).toEqual({
        amount: 25,
        covers: ["Music"],
      });

      await prisma.envelopeEntry.updateMany({
        where: { envelopeId: loss.id, kind: "ADJUSTMENT" },
        data: { amount: -30 },
      });
      expect(await insights(user.id)).not.toHaveProperty("monthYield");
    });

    it("notices when small purchases add up to more than usual", async () => {
      const user = await createTestUser();
      await spendMonthly(user.id, "02", 12);
      await spendMonthly(user.id, "03", 38);
      await spendMonthly(user.id, "04", 200);
      await spend(user.id, "2026-12-03", 39.9);
      expect(await insights(user.id)).not.toHaveProperty("smallPurchases");

      await spend(user.id, "2026-12-04", 15.1);
      await spend(user.id, "2026-12-04", 300);
      expect((await insights(user.id)).smallPurchases).toEqual({
        count: 2,
        total: 55,
        limit: 40,
        usual: 50,
      });
    });
  });
});

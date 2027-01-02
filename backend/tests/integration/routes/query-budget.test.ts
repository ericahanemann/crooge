import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

// Counts every query the app issues. These tests pin down that the hot read
// paths issue the same number of queries no matter how much data the user
// has — a per-row query in any of them was invisible locally (~1ms per
// round trip) but added a network round trip per row in production.
const counter = { queries: 0 };

vi.mock("../../../src/lib/prisma.ts", async () => {
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const { PrismaClient } = await import(
    "../../../src/generated/prisma/client.ts"
  );
  const base = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  return {
    prisma: base.$extends({
      query: {
        async $allOperations({ args, query }) {
          counter.queries++;
          return query(args);
        },
      },
    }),
  };
});

const { app } = await import("../../../src/app.ts");
const {
  createTestCreditCard,
  createTestEnvelope,
  createTestRecurringSeries,
  createTestSharedExpense,
  createTestTransaction,
  createTestUser,
} = await import("../../setup/factories.ts");
const { prisma, resetDatabase } = await import("../../setup/test-db.ts");

async function get(userId: string, url: string) {
  counter.queries = 0;
  const response = await app.inject({
    method: "GET",
    url,
    headers: { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` },
  });
  expect(response.statusCode).toBe(200);
  return { queries: counter.queries, body: response.json() };
}

function utc(year: number, month: number, day: number) {
  return new Date(Date.UTC(year, month - 1, day));
}

describe("query budget of hot read paths", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  it("GET /transactions materializes recurring occurrences in a fixed number of queries, however many series exist", async () => {
    async function userWithSeries(count: number) {
      const user = await createTestUser();
      for (let i = 0; i < count; i++) {
        await createTestRecurringSeries(user.id, {
          description: `Subscription ${i}`,
          startDate: utc(2026, 1, 15),
        });
      }
      return user;
    }
    const url = "/api/v1/transactions?month=2026-03";
    const one = await userWithSeries(1);
    const ten = await userWithSeries(10);

    const firstVisitOne = await get(one.id, url);
    const firstVisitTen = await get(ten.id, url);
    expect(firstVisitTen.queries).toBe(firstVisitOne.queries);
    expect(firstVisitTen.body.total).toBe(10);

    const revisitOne = await get(one.id, url);
    const revisitTen = await get(ten.id, url);
    expect(revisitTen.queries).toBe(revisitOne.queries);
    expect(revisitTen.queries).toBeLessThan(firstVisitTen.queries);
    expect(revisitTen.body.total).toBe(10);
  });

  it("GET /transactions loads shares in a fixed number of queries, however many expenses are shared", async () => {
    async function userWithSharedExpenses(count: number) {
      const user = await createTestUser();
      const friend = await createTestUser();
      for (let i = 0; i < count; i++) {
        const expense = await createTestTransaction(user.id, {
          date: utc(2026, 3, i + 1),
        });
        await createTestSharedExpense(expense, friend.id);
      }
      return user;
    }
    const url = "/api/v1/transactions?month=2026-03";
    const one = await userWithSharedExpenses(1);
    const ten = await userWithSharedExpenses(10);

    const withOne = await get(one.id, url);
    const withTen = await get(ten.id, url);
    expect(withTen.queries).toBe(withOne.queries);
    expect(
      (withTen.body.items as { shares: unknown[] }[]).every(
        (item) => item.shares.length === 1,
      ),
    ).toBe(true);
  });

  it("GET /shared-expenses answers in a fixed number of queries, however many shares and people there are", async () => {
    async function userWithDebts(count: number) {
      const user = await createTestUser();
      for (let i = 0; i < count; i++) {
        const other = await createTestUser();
        const theirs = await createTestTransaction(other.id, {
          date: utc(2026, 3, i + 1),
        });
        const mine = await createTestTransaction(user.id, {
          date: utc(2026, 3, i + 1),
        });
        await createTestSharedExpense(theirs, user.id);
        await createTestSharedExpense(mine, other.id, { status: "PAID" });
      }
      return user;
    }
    const url = "/api/v1/shared-expenses";
    const one = await get((await userWithDebts(1)).id, url);
    const five = await get((await userWithDebts(5)).id, url);

    // The lists and totals, then what they all refer to, looked up once.
    expect(one.queries).toBe(15);
    expect(five.queries).toBe(15);
    expect(five.body.balances).toHaveLength(5);
    expect(five.body.owedByMe.due.items).toHaveLength(5);
    expect(five.body.owedToMe.paid.items).toHaveLength(5);
  });

  it("GET /envelopes answers in a fixed number of queries, however many envelopes there are", async () => {
    async function userWithEnvelopes(count: number) {
      const user = await createTestUser();
      for (let i = 0; i < count; i++) {
        await createTestEnvelope(user.id, {
          entries: [{ kind: "DEPOSIT", amount: 10, date: "2026-03-01" }],
        });
      }
      return user;
    }
    const one = await get((await userWithEnvelopes(1)).id, "/api/v1/envelopes");
    const ten = await get(
      (await userWithEnvelopes(10)).id,
      "/api/v1/envelopes",
    );

    // The envelopes, and the recurring series and expenses behind the
    // suggested emergency goal.
    expect(one.queries).toBe(3);
    expect(ten.queries).toBe(3);
    expect(ten.body.total).toBe(100);
  });

  it("GET /envelopes doesn't work out a suggested goal for someone who has an emergency envelope", async () => {
    const user = await createTestUser();
    const { id } = await createTestEnvelope(user.id);
    await prisma.user.update({
      where: { id: user.id },
      data: { emergencyEnvelopeId: id },
    });

    expect((await get(user.id, "/api/v1/envelopes")).queries).toBe(1);
  });

  it("GET /transactions catches up overdue bills in a fixed number of queries, however many are overdue", async () => {
    async function userWithOverdueBills(count: number) {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 4,
        dueDay: 10,
      });
      for (let i = 0; i < count; i++) {
        const closingDate = utc(2025, i + 2, 4);
        await prisma.creditCardBill.create({
          data: {
            creditCardId: card.id,
            cycleMonth: closingDate.toISOString().slice(0, 7),
            closingDate,
            dueDate: utc(2025, i + 2, 10),
          },
        });
        await createTestTransaction(user.id, {
          creditCardId: card.id,
          paymentMethod: "CREDIT",
          amount: 10 * (i + 1),
          date: utc(2025, i + 1, 20),
        });
      }
      return user;
    }
    const url = "/api/v1/transactions?month=2026-03";
    const one = await userWithOverdueBills(1);
    const five = await userWithOverdueBills(5);

    const withOne = await get(one.id, url);
    const withFive = await get(five.id, url);
    expect(withFive.queries).toBe(withOne.queries);

    const billRows = await prisma.transaction.findMany({
      where: { userId: five.id, creditCardBillId: { not: null } },
      orderBy: { date: "asc" },
    });
    expect(billRows.map((row) => Number(row.amount))).toEqual([
      10, 20, 30, 40, 50,
    ]);
  });

  it("GET /credit-cards/:id/bills computes every bill's amount in a fixed number of queries, however many bills are on the page", async () => {
    async function cardWithBills(count: number) {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 4,
        dueDay: 10,
      });
      for (let i = 0; i < count; i++) {
        const closingDate = utc(2025, i + 1, 4);
        await prisma.creditCardBill.create({
          data: {
            creditCardId: card.id,
            cycleMonth: closingDate.toISOString().slice(0, 7),
            closingDate,
            dueDate: utc(2025, i + 1, 10),
          },
        });
        await createTestTransaction(user.id, {
          creditCardId: card.id,
          paymentMethod: "CREDIT",
          amount: 0.1,
          date: utc(2025, i + 1, 1),
        });
      }
      return { user, card };
    }
    const one = await cardWithBills(1);
    const twelve = await cardWithBills(12);

    const withOne = await get(
      one.user.id,
      `/api/v1/credit-cards/${one.card.id}/bills`,
    );
    const withTwelve = await get(
      twelve.user.id,
      `/api/v1/credit-cards/${twelve.card.id}/bills`,
    );
    expect(withTwelve.queries).toBe(withOne.queries);
    expect(
      (withTwelve.body.items as { amount: number }[]).map((b) => b.amount),
    ).toEqual(Array(12).fill(0.1));
  });

  it("GET /credit-cards/:id derives available credit from the current bill it already loads, without looking it up again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-03-05T12:00:00Z"));
    try {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        limit: 1000,
        closingDay: 10,
        dueDay: 20,
      });
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        paymentMethod: "CREDIT",
        amount: 250,
        date: utc(2026, 3, 1),
      });

      const { queries, body } = await get(
        user.id,
        `/api/v1/credit-cards/${card.id}`,
      );

      // card + current bill row + current bill amount + upcoming count.
      // Going through `getAvailableCredit` here re-fetched the bill row and
      // re-summed the cycle (6 queries).
      expect(queries).toBe(4);
      expect(body.available).toBe(750);
      expect(body.currentBill).toMatchObject({ month: "2026-03", amount: 250 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("GET /credit-cards/due-bills answers in a fixed number of queries, however many cards and bills there are", async () => {
    async function userWithCards(count: number) {
      const user = await createTestUser();
      for (let c = 0; c < count; c++) {
        const card = await createTestCreditCard(user.id, {
          closingDay: 4,
          dueDay: 10,
        });
        for (let i = 0; i < 6; i++) {
          const closingDate = utc(2026, 1 + i, 4);
          await prisma.creditCardBill.create({
            data: {
              creditCardId: card.id,
              cycleMonth: closingDate.toISOString().slice(0, 7),
              closingDate,
              dueDate: utc(2026, 1 + i, 10),
            },
          });
          await createTestTransaction(user.id, {
            creditCardId: card.id,
            paymentMethod: "CREDIT",
            amount: 10,
            date: utc(2026, 1 + i, 1),
          });
        }
      }
      return user;
    }
    const url = "/api/v1/credit-cards/due-bills?month=2026-03";
    const one = await userWithCards(1);
    const four = await userWithCards(4);

    const withOne = await get(one.id, url);
    const withFour = await get(four.id, url);

    expect(withOne.queries).toBe(3);
    expect(withFour.queries).toBe(3);
    expect(withFour.body).toHaveLength(4);
  });

  it("GET /dashboard/* answers in a fixed number of queries, however much there is to go through", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-07-15T12:00:00Z"));
    try {
      const userWith = async (count: number) => {
        const user = await createTestUser();
        for (let i = 0; i < count; i++) {
          const card = await createTestCreditCard(user.id);
          await createTestRecurringSeries(user.id, {
            startDate: utc(2026, 7, 1),
          });
          await createTestEnvelope(user.id);
          for (let month = 1; month <= 8; month++) {
            await createTestTransaction(user.id, {
              creditCardId: card.id,
              amount: 10,
              date: utc(2026, month, 1 + i),
            });
          }
        }
        return user;
      };
      const one = await userWith(1);
      const four = await userWith(4);

      // Cards, recurring series, purchases and paid bills, then the income
      // and whether there are expenses at all.
      const commitments = "/api/v1/dashboard/commitments";
      expect((await get(one.id, commitments)).queries).toBe(6);
      expect((await get(four.id, commitments)).queries).toBe(6);

      // Expenses (after making sure the recurring ones are there), recurring
      // series, cards with their bills and purchases, and envelopes.
      const insights = "/api/v1/dashboard/insights";
      expect((await get(one.id, insights)).queries).toBe(8);
      const withFour = await get(four.id, insights);
      expect(withFour.queries).toBe(8);
      expect(withFour.body.recurring).toHaveLength(4);
    } finally {
      vi.useRealTimers();
    }
  });
});

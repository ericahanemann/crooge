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
  cardSchedules,
  cycleDateFilter,
  getCycleForDate,
} from "../../../src/modules/credit-cards/billing-cycle.ts";
import {
  createTestCreditCard,
  createTestCreditCardWithBill,
  createTestTransaction,
  createTestUser,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

async function authHeader(userId: string) {
  return { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
}

function nextCycleMonth(cycleMonth: string, monthsAhead: number): string {
  const [year, month] = cycleMonth.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, month - 1 + monthsAhead, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

describe("credit cards routes", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe("POST /credit-cards", () => {
    it("creates a card with full available credit", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/credit-cards",
        headers: await authHeader(user.id),
        payload: {
          name: "Nubank",
          brand: "mastercard",
          limit: 2000,
          closingDay: 10,
          dueDay: 20,
        },
      });

      expect(response.statusCode).toBe(201);
      expect(response.json()).toMatchObject({
        name: "Nubank",
        brand: "mastercard",
        limit: 2000,
        available: 2000,
      });
    });

    it("ensures a CreditCardBill row for the current cycle", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/credit-cards",
        headers: await authHeader(user.id),
        payload: {
          name: "Nubank",
          brand: "visa",
          limit: 2000,
          closingDay: 10,
          dueDay: 20,
        },
      });

      const cardId = response.json().id;
      const bill = await prisma.creditCardBill.findFirst({
        where: { creditCardId: cardId },
      });
      expect(bill).not.toBeNull();
    });

    it("rejects invalid limit/closingDay/dueDay with 400", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "POST",
        url: "/api/v1/credit-cards",
        headers: await authHeader(user.id),
        payload: {
          name: "Nubank",
          brand: "visa",
          limit: -1,
          closingDay: 40,
          dueDay: 40,
        },
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe("PATCH /credit-cards/:id", () => {
    it("updates a card's fields", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, { name: "Old name" });

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
        payload: {
          name: "New name",
          brand: "amex",
          limit: 500,
          closingDay: card.closingDay,
          dueDay: card.dueDay,
        },
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        name: "New name",
        brand: "amex",
      });
    });

    it("returns 404 when not found", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/credit-cards/${crypto.randomUUID()}`,
        headers: await authHeader(user.id),
        payload: {
          name: "X",
          brand: "visa",
          limit: 1,
          closingDay: 1,
          dueDay: 2,
        },
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const card = await createTestCreditCard(owner.id);

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(attacker.id),
        payload: {
          name: "X",
          brand: "visa",
          limit: 1,
          closingDay: 1,
          dueDay: 2,
        },
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when the card is archived", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        archivedAt: new Date(),
      });

      const response = await app.inject({
        method: "PATCH",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
        payload: {
          name: "X",
          brand: "visa",
          limit: 1,
          closingDay: 1,
          dueDay: 2,
        },
      });

      expect(response.statusCode).toBe(404);
    });

    describe("changing the closing/due day", () => {
      // Which cycle an edit applies from depends on today's date, so these
      // pin the clock (Date only — timers and I/O stay real).
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] });
        vi.setSystemTime(new Date("2026-03-05T12:00:00Z"));
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      function utc(year: number, month: number, day: number) {
        return new Date(Date.UTC(year, month - 1, day));
      }

      async function patchSchedule(
        userId: string,
        card: Awaited<ReturnType<typeof createTestCreditCard>>,
        closingDay: number,
        dueDay: number,
      ) {
        return app.inject({
          method: "PATCH",
          url: `/api/v1/credit-cards/${card.id}`,
          headers: await authHeader(userId),
          payload: {
            name: card.name,
            brand: "visa",
            limit: Number(card.limit),
            closingDay,
            dueDay,
          },
        });
      }

      it("applies from the open cycle when the new closing day is still ahead, refreshing that bill's dates", async () => {
        const user = await createTestUser();
        const { card, bill } = await createTestCreditCardWithBill(user.id, {
          card: { closingDay: 10, dueDay: 20 },
        });
        expect(bill.cycleMonth).toBe("2026-03");

        const response = await patchSchedule(user.id, card, 12, 22);

        expect(response.statusCode).toBe(200);
        const updatedBill = await prisma.creditCardBill.findUniqueOrThrow({
          where: { id: bill.id },
        });
        expect(updatedBill.cycleMonth).toBe("2026-03");
        expect(updatedBill.closingDate).toEqual(utc(2026, 3, 12));
        expect(updatedBill.dueDate).toEqual(utc(2026, 3, 22));

        const schedules = await prisma.creditCardSchedule.findMany({
          where: { creditCardId: card.id },
          orderBy: { effectiveFrom: "asc" },
        });
        expect(
          schedules.map(({ effectiveFrom, closingDay, dueDay }) => ({
            effectiveFrom,
            closingDay,
            dueDay,
          })),
        ).toEqual([
          { effectiveFrom: "0000-01", closingDay: 10, dueDay: 20 },
          { effectiveFrom: "2026-03", closingDay: 12, dueDay: 22 },
        ]);
      });

      it("keeps every bill before the change on its original dates and purchases, paid or not", async () => {
        const user = await createTestUser();
        const card = await createTestCreditCard(user.id, {
          closingDay: 10,
          dueDay: 20,
        });
        const billFor = (cycleMonth: string, month: number, paid = false) =>
          prisma.creditCardBill.create({
            data: {
              creditCardId: card.id,
              cycleMonth,
              closingDate: utc(2026, month, 10),
              dueDate: utc(2026, month, 20),
              paidAt: paid ? utc(2026, month, 15) : null,
              paidAmount: paid ? 30 : null,
            },
          });
        const paidJanuary = await billFor("2026-01", 1, true);
        const unpaidFebruary = await billFor("2026-02", 2);
        const openMarch = await billFor("2026-03", 3);
        const futureApril = await billFor("2026-04", 4);
        await createTestTransaction(user.id, {
          creditCardId: card.id,
          paymentMethod: "CREDIT",
          amount: 40,
          date: utc(2026, 1, 15),
        });

        // Closing on the 5th would already have closed March's cycle today
        // (Mar 5), so the change waits for April's.
        const response = await patchSchedule(user.id, card, 5, 15);
        expect(response.statusCode).toBe(200);

        for (const before of [paidJanuary, unpaidFebruary, openMarch]) {
          const after = await prisma.creditCardBill.findUniqueOrThrow({
            where: { id: before.id },
          });
          expect(after.closingDate).toEqual(before.closingDate);
          expect(after.dueDate).toEqual(before.dueDate);
        }
        const april = await prisma.creditCardBill.findUniqueOrThrow({
          where: { id: futureApril.id },
        });
        expect(april.closingDate).toEqual(utc(2026, 4, 5));
        expect(april.dueDate).toEqual(utc(2026, 4, 15));

        // February's window is still Jan 10 – Feb 10, so the Jan 15 purchase
        // stays on it rather than moving under the new closing day.
        const transactions = await app.inject({
          method: "GET",
          url: `/api/v1/credit-cards/${card.id}/transactions?month=2026-02`,
          headers: await authHeader(user.id),
        });
        expect(transactions.statusCode).toBe(200);
        expect(
          (transactions.json() as { amount: number }[]).map((t) => t.amount),
        ).toEqual([-40]);
      });

      it("replaces an earlier change made for the same cycle instead of stacking another", async () => {
        const user = await createTestUser();
        const card = await createTestCreditCard(user.id, {
          closingDay: 10,
          dueDay: 20,
        });

        expect((await patchSchedule(user.id, card, 12, 22)).statusCode).toBe(
          200,
        );
        expect((await patchSchedule(user.id, card, 14, 24)).statusCode).toBe(
          200,
        );

        const schedules = await prisma.creditCardSchedule.findMany({
          where: { creditCardId: card.id },
          orderBy: { effectiveFrom: "asc" },
        });
        expect(
          schedules.map(({ effectiveFrom, closingDay }) => ({
            effectiveFrom,
            closingDay,
          })),
        ).toEqual([
          { effectiveFrom: "0000-01", closingDay: 10 },
          { effectiveFrom: "2026-03", closingDay: 14 },
        ]);
      });
    });
  });

  describe("DELETE /credit-cards/:id", () => {
    it("archives a card with no outstanding balance", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(204);
      const row = await prisma.creditCard.findUniqueOrThrow({
        where: { id: card.id },
      });
      expect(row.archivedAt).not.toBeNull();
    });

    it("returns 404 when not found", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${crypto.randomUUID()}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const card = await createTestCreditCard(owner.id);

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(attacker.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 409 when the current cycle has an unpaid balance", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, { limit: 1000 });
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        amount: 100,
        date: new Date(),
      });

      const response = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(409);
    });

    it("is idempotent: re-archiving an already-archived card returns 204", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const first = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });
      expect(first.statusCode).toBe(204);

      const second = await app.inject({
        method: "DELETE",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });
      expect(second.statusCode).toBe(204);
    });
  });

  describe("GET /credit-cards/:id", () => {
    it("returns card detail with currentBill and upcomingBillsCount", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.currentBill).toMatchObject({ status: expect.any(String) });
      expect(body.upcomingBillsCount).toBe(0);
    });

    it("returns 404 when not found", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${crypto.randomUUID()}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const card = await createTestCreditCard(owner.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(attacker.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("still reports today's live cycle as currentBill even with an old unpaid bill sitting around", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const current = getCycleForDate(cardSchedules(card), new Date());

      // a bill from 2 cycles ago that was never paid off
      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: nextCycleMonth(current.cycleMonth, -2),
          closingDate: new Date(),
          dueDate: new Date(),
          paidAt: null,
        },
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().currentBill).toMatchObject({
        month: current.cycleMonth,
        status: "current",
      });
    });

    it("is reachable for an archived card", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        archivedAt: new Date(),
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
    });

    it("excludes paid future bills from upcomingBillsCount", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const current = getCycleForDate(cardSchedules(card), new Date());

      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: nextCycleMonth(current.cycleMonth, 1),
          closingDate: new Date(),
          dueDate: new Date(),
          paidAt: null,
        },
      });
      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: nextCycleMonth(current.cycleMonth, 2),
          closingDate: new Date(),
          dueDate: new Date(),
          paidAt: new Date(),
          paidAmount: 0,
        },
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json().upcomingBillsCount).toBe(1);
    });
  });

  describe("GET /credit-cards", () => {
    it("lists only non-archived cards for the caller", async () => {
      const user = await createTestUser();
      const activeCard = await createTestCreditCard(user.id, {
        name: "Active",
      });
      await createTestCreditCard(user.id, {
        name: "Archived",
        archivedAt: new Date(),
      });

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/credit-cards",
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe(activeCard.id);
    });

    it("excludes other users' cards", async () => {
      const user = await createTestUser();
      const otherUser = await createTestUser();
      await createTestCreditCard(otherUser.id);

      const response = await app.inject({
        method: "GET",
        url: "/api/v1/credit-cards",
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toHaveLength(0);
    });
  });

  describe("GET /credit-cards/due-bills", () => {
    // Which cycle is "open" depends on today's date, so pin the clock
    // (Date only — timers and I/O stay real). On 2026-03-05 a card closing
    // the 10th / due the 20th has 2026-03 open: closes Mar 10, due Mar 20.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-03-05T12:00:00Z"));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    function utc(year: number, month: number, day: number) {
      return new Date(Date.UTC(year, month - 1, day));
    }

    async function addBill(
      creditCardId: string,
      cycleMonth: string,
      closingDate: Date,
      dueDate: Date,
      paidAt: Date | null = null,
    ) {
      await prisma.creditCardBill.create({
        data: { creditCardId, cycleMonth, closingDate, dueDate, paidAt },
      });
    }

    async function charge(
      userId: string,
      creditCardId: string,
      amount: number,
      date: Date,
    ) {
      await createTestTransaction(userId, {
        creditCardId,
        paymentMethod: "CREDIT",
        amount,
        date,
      });
    }

    async function getDueBills(userId: string, month: string) {
      return app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/due-bills?month=${month}`,
        headers: await authHeader(userId),
      });
    }

    /** Due Jan (unpaid, 80) → Feb (paid, 30) → Mar (open, no row, 250) → Apr (unpaid, 40) → May (paid early, 60). */
    async function cardWithHistory(userId: string) {
      const card = await createTestCreditCard(userId, {
        name: "Nubank",
        brand: "MASTERCARD",
        closingDay: 10,
        dueDay: 20,
      });
      await addBill(card.id, "2026-01", utc(2026, 1, 10), utc(2026, 1, 20));
      await charge(userId, card.id, 80, utc(2025, 12, 20));
      await addBill(
        card.id,
        "2026-02",
        utc(2026, 2, 10),
        utc(2026, 2, 20),
        utc(2026, 2, 18),
      );
      await charge(userId, card.id, 30, utc(2026, 1, 15));
      await charge(userId, card.id, 250, utc(2026, 3, 1));
      await addBill(card.id, "2026-04", utc(2026, 4, 10), utc(2026, 4, 20));
      await charge(userId, card.id, 40, utc(2026, 3, 15));
      await addBill(
        card.id,
        "2026-05",
        utc(2026, 5, 10),
        utc(2026, 5, 20),
        utc(2026, 3, 1),
      );
      await charge(userId, card.id, 60, utc(2026, 4, 15));
      return card;
    }

    it("returns an empty list for a user with no cards", async () => {
      const user = await createTestUser();

      const response = await getDueBills(user.id, "2026-03");

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    });

    it("returns the open cycle as the bill due this month even before it has a bill row, plus the unpaid total after it", async () => {
      const user = await createTestUser();
      const card = await cardWithHistory(user.id);

      const response = await getDueBills(user.id, "2026-03");

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([
        {
          card: { id: card.id, name: "Nubank", brand: "mastercard" },
          bill: {
            month: "2026-03",
            amount: 250,
            status: "current",
            closingDate: "2026-03-10",
            dueDate: "2026-03-20",
          },
          // April's 40; May was paid early.
          upcomingTotal: 40,
        },
      ]);
    });

    it("returns a past month's unpaid bill as overdue, and counts every unpaid bill after that month (not after today)", async () => {
      const user = await createTestUser();
      await cardWithHistory(user.id);

      const response = await getDueBills(user.id, "2026-01");

      const [entry] = response.json();
      expect(entry.bill).toEqual({
        month: "2026-01",
        amount: 80,
        status: "overdue",
        closingDate: "2026-01-10",
        dueDate: "2026-01-20",
      });
      // March's open 250 + April's 40; February and May are paid.
      expect(entry.upcomingTotal).toBe(290);
    });

    it("returns a paid bill with its paid status", async () => {
      const user = await createTestUser();
      await cardWithHistory(user.id);

      const response = await getDueBills(user.id, "2026-02");

      expect(response.json()[0].bill).toMatchObject({
        month: "2026-02",
        amount: 30,
        status: "paid",
      });
    });

    it("returns a null bill for a month with nothing due", async () => {
      const user = await createTestUser();
      await cardWithHistory(user.id);

      const response = await getDueBills(user.id, "2025-06");

      const [entry] = response.json();
      expect(entry.bill).toBeNull();
      expect(entry.upcomingTotal).toBe(370);
    });

    it("finds a bill that closed the month before it's due", async () => {
      const user = await createTestUser();
      // Closes the 25th, due the 5th of the next month: the bill due in
      // March is the 2026-02 cycle (Jan 25 – Feb 25).
      const card = await createTestCreditCard(user.id, {
        closingDay: 25,
        dueDay: 5,
      });
      await addBill(card.id, "2026-02", utc(2026, 2, 25), utc(2026, 3, 5));
      await charge(user.id, card.id, 120, utc(2026, 2, 1));

      const response = await getDueBills(user.id, "2026-03");

      expect(response.json()[0].bill).toEqual({
        month: "2026-02",
        amount: 120,
        status: "overdue",
        closingDate: "2026-02-25",
        dueDate: "2026-03-05",
      });
    });

    it("lists the caller's active cards oldest first, skipping archived cards and other users' cards", async () => {
      const user = await createTestUser();
      const other = await createTestUser();
      const first = await createTestCreditCard(user.id, { name: "First" });
      await createTestCreditCard(user.id, {
        name: "Archived",
        archivedAt: new Date(),
      });
      const second = await createTestCreditCard(user.id, { name: "Second" });
      await charge(user.id, second.id, 15, utc(2026, 3, 1));
      const othersCard = await createTestCreditCard(other.id);
      await charge(other.id, othersCard.id, 999, utc(2026, 3, 1));

      const response = await getDueBills(user.id, "2026-03");

      const body = response.json();
      expect(body.map((e: { card: { name: string } }) => e.card.name)).toEqual([
        "First",
        "Second",
      ]);
      expect(body[0].card.id).toBe(first.id);
      expect(body[0].bill.amount).toBe(0);
      expect(body[1].bill.amount).toBe(15);
    });

    it("rejects a malformed month with 400", async () => {
      const user = await createTestUser();

      const response = await getDueBills(user.id, "2026-13");

      expect(response.statusCode).toBe(400);
    });

    it("rejects an unauthenticated request with 401", async () => {
      const response = await app.inject({
        method: "GET",
        url: "/api/v1/credit-cards/due-bills?month=2026-03",
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe("GET /credit-cards/:id/bills", () => {
    it("returns default pagination", async () => {
      const user = await createTestUser();
      const { card } = await createTestCreditCardWithBill(user.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.page).toBe(1);
      expect(body.pageSize).toBe(12);
      expect(body.total).toBeGreaterThanOrEqual(1);
    });

    it("rejects pageSize above 60 with 400", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills?pageSize=61`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(400);
    });

    it("returns 404 when not found", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${crypto.randomUUID()}/bills`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const card = await createTestCreditCard(owner.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills`,
        headers: await authHeader(attacker.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("reflects paid/overdue/current/future status per bill", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const current = getCycleForDate(cardSchedules(card), new Date());

      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: nextCycleMonth(current.cycleMonth, 1),
          closingDate: new Date(),
          dueDate: new Date(),
          paidAt: null,
        },
      });
      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: current.cycleMonth,
          closingDate: current.closingDate,
          dueDate: current.dueDate,
          paidAt: new Date(),
          paidAmount: 0,
        },
      });
      await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: nextCycleMonth(current.cycleMonth, -1),
          closingDate: new Date(),
          dueDate: new Date(),
          paidAt: null,
        },
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const statuses = response
        .json()
        .items.map((item: { status: string }) => item.status);
      expect(statuses).toContain("future");
      expect(statuses).toContain("paid");
      expect(statuses).toContain("overdue");
    });

    it("returns only cycles from `from` on, with their amounts", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const current = getCycleForDate(cardSchedules(card), new Date());
      const past = nextCycleMonth(current.cycleMonth, -1);
      const future = nextCycleMonth(current.cycleMonth, 1);

      for (const cycleMonth of [past, current.cycleMonth, future]) {
        await prisma.creditCardBill.create({
          data: {
            creditCardId: card.id,
            cycleMonth,
            closingDate: new Date(),
            dueDate: new Date(),
            paidAt: null,
          },
        });
      }
      // One purchase in the current cycle, and one in the previous cycle
      // that must not leak into the result (its window is excluded).
      const window = cycleDateFilter(cardSchedules(card), current.cycleMonth);
      const day = 24 * 60 * 60 * 1000;
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        paymentMethod: "CREDIT",
        amount: 40,
        date: new Date(window.gte.getTime() + day),
      });
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        paymentMethod: "CREDIT",
        amount: 100,
        date: new Date(window.gte.getTime() - day),
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills?from=${current.cycleMonth}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.total).toBe(2);
      expect(
        body.items.map((b: { month: string; amount: number }) => [
          b.month,
          b.amount,
        ]),
      ).toEqual([
        [future, 0],
        [current.cycleMonth, 40],
      ]);
    });

    it("rejects a malformed `from` with 400", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills?from=2026-13`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(400);
    });
  });

  describe("GET /credit-cards/:id/transactions", () => {
    it("returns only transactions within the requested billing cycle", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const cycle = getCycleForDate(cardSchedules(card), new Date());

      const lastDayOfCycle = new Date(
        Date.UTC(
          cycle.closingDate.getUTCFullYear(),
          cycle.closingDate.getUTCMonth(),
          cycle.closingDate.getUTCDate() - 1,
        ),
      );
      const inCycle = await createTestTransaction(user.id, {
        creditCardId: card.id,
        date: lastDayOfCycle,
      });
      const nextMonthDate = new Date(
        Date.UTC(
          cycle.closingDate.getUTCFullYear(),
          cycle.closingDate.getUTCMonth() + 1,
          cycle.closingDate.getUTCDate() + 1,
        ),
      );
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        date: nextMonthDate,
      });

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/transactions?month=${cycle.cycleMonth}`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body).toHaveLength(1);
      expect(body[0].id).toBe(inCycle.id);
    });

    it("returns 404 when not found", async () => {
      const user = await createTestUser();

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${crypto.randomUUID()}/transactions?month=2026-01`,
        headers: await authHeader(user.id),
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const card = await createTestCreditCard(owner.id);

      const response = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/transactions?month=2026-01`,
        headers: await authHeader(attacker.id),
      });

      expect(response.statusCode).toBe(404);
    });
  });

  describe("POST /credit-cards/:id/bills/:month/pay", () => {
    it("pays the computed bill amount", async () => {
      const user = await createTestUser();
      const { card, bill } = await createTestCreditCardWithBill(user.id, {
        card: { closingDay: 10, dueDay: 20 },
      });
      const cycle = { cycleMonth: bill.cycleMonth };
      await createTestTransaction(user.id, {
        creditCardId: card.id,
        amount: 100,
        date: new Date(),
      });

      const response = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/${cycle.cycleMonth}/pay`,
        headers: await authHeader(user.id),
        payload: {},
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ status: "paid", amount: 100 });

      const materialized = await prisma.transaction.findFirst({
        where: { userId: user.id, creditCardBillId: { not: null } },
      });
      expect(materialized).not.toBeNull();
    });

    it("pays a caller-supplied amount override", async () => {
      const user = await createTestUser();
      const { card, bill } = await createTestCreditCardWithBill(user.id, {
        card: { closingDay: 10, dueDay: 20 },
      });
      const cycle = { cycleMonth: bill.cycleMonth };

      const response = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/${cycle.cycleMonth}/pay`,
        headers: await authHeader(user.id),
        payload: { amount: 42 },
      });

      expect(response.statusCode).toBe(200);
      const paidBill = await prisma.creditCardBill.findFirstOrThrow({
        where: { creditCardId: card.id, cycleMonth: cycle.cycleMonth },
      });
      expect(Number(paidBill.paidAmount)).toBe(42);
    });

    it("returns 404 when the bill doesn't exist", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id);

      const response = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/1999-01/pay`,
        headers: await authHeader(user.id),
        payload: {},
      });

      expect(response.statusCode).toBe(404);
    });

    it("returns 404 when owned by another user", async () => {
      const owner = await createTestUser();
      const attacker = await createTestUser();
      const { card, bill } = await createTestCreditCardWithBill(owner.id, {
        card: { closingDay: 10, dueDay: 20 },
      });
      const cycle = { cycleMonth: bill.cycleMonth };

      const response = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/${cycle.cycleMonth}/pay`,
        headers: await authHeader(attacker.id),
        payload: {},
      });

      expect(response.statusCode).toBe(404);
      const stillUnpaid = await prisma.creditCardBill.findUniqueOrThrow({
        where: { id: bill.id },
      });
      expect(stillUnpaid.paidAt).toBeNull();
    });

    it("returns 409 when the bill is already paid", async () => {
      const user = await createTestUser();
      const { card, bill } = await createTestCreditCardWithBill(user.id, {
        card: { closingDay: 10, dueDay: 20 },
      });
      const cycle = { cycleMonth: bill.cycleMonth };

      const first = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/${cycle.cycleMonth}/pay`,
        headers: await authHeader(user.id),
        payload: {},
      });
      expect(first.statusCode).toBe(200);

      const second = await app.inject({
        method: "POST",
        url: `/api/v1/credit-cards/${card.id}/bills/${cycle.cycleMonth}/pay`,
        headers: await authHeader(user.id),
        payload: {},
      });
      expect(second.statusCode).toBe(409);
    });
  });

  // Regression: `getCycleForDate` rolls a purchase made ON the closing day
  // into the next bill, but bill amounts and the per-cycle transaction list
  // used to window cycles as (previous closing, closing] — so that same
  // purchase still showed up on, and was charged to, the bill that closed.
  describe("closing-day boundary", () => {
    it("bills and lists a purchase made on the closing day under the next cycle, everywhere", async () => {
      const user = await createTestUser();
      const card = await createTestCreditCard(user.id, {
        limit: 10_000,
        closingDay: 4,
        dueDay: 10,
      });
      const headers = await authHeader(user.id);

      for (const [date, amount] of [
        ["2027-03-03", 10],
        ["2027-03-04", 100],
      ] as const) {
        const created = await app.inject({
          method: "POST",
          url: "/api/v1/transactions",
          headers,
          payload: {
            type: "expense",
            description: `bought ${date}`,
            amount,
            date,
            category: "shopping",
            paymentMethod: "credit",
            creditCardId: card.id,
          },
        });
        expect(created.statusCode).toBe(201);
      }

      const listFor = async (month: string) => {
        const response = await app.inject({
          method: "GET",
          url: `/api/v1/credit-cards/${card.id}/transactions?month=${month}`,
          headers,
        });
        expect(response.statusCode).toBe(200);
        return (response.json() as { date: string }[]).map((t) => t.date);
      };
      expect(await listFor("2027-03")).toEqual(["2027-03-03"]);
      expect(await listFor("2027-04")).toEqual(["2027-03-04"]);

      const bills = await app.inject({
        method: "GET",
        url: `/api/v1/credit-cards/${card.id}/bills`,
        headers,
      });
      const byMonth = Object.fromEntries(
        (
          bills.json() as { items: { month: string; amount: number }[] }
        ).items.map((bill) => [bill.month, bill.amount]),
      );
      expect(byMonth["2027-03"]).toBe(10);
      expect(byMonth["2027-04"]).toBe(100);
    });
  });
});

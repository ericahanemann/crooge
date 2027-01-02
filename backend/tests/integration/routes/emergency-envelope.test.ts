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
  createTestRecurringSeries,
  createTestSharedEnvelope,
  createTestSharedExpense,
  createTestTransaction,
  createTestUser,
  TEST_USER_PASSWORD,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

function as(userId: string) {
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
  return (
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    payload?: Record<string, unknown>,
  ) => app.inject({ method, url: `/api/v1${path}`, headers, payload });
}

type Request = ReturnType<typeof as>;

const overview = async (request: Request) =>
  (await request("GET", "/envelopes")).json();

/** The names of the envelopes marked as the emergency one. */
const marked = async (request: Request): Promise<string[]> =>
  (await overview(request)).envelopes
    .filter((envelope: { emergency: boolean }) => envelope.emergency)
    .map((envelope: { name: string }) => envelope.name);

const mark = (request: Request, id: string, emergency = true) =>
  request("PATCH", `/envelopes/${id}`, { emergency });

describe("the emergency envelope", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe("marking", () => {
    it("can be done when creating it, in place of the one there was", async () => {
      const request = as((await createTestUser()).id);

      const first = await request("POST", "/envelopes", {
        name: "Rainy day",
        emergency: true,
      });
      expect(first.statusCode).toBe(201);
      expect(first.json().emergency).toBe(true);
      await request("POST", "/envelopes", { name: "Trip" });
      expect(await marked(request)).toEqual(["Rainy day"]);

      await request("POST", "/envelopes", { name: "Safety", emergency: true });
      expect(await marked(request)).toEqual(["Safety"]);
    });

    it("moves from one envelope to another, which says what it would replace", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const fund = await createTestEnvelope(user.id, { name: "Fund" });
      const trip = await createTestEnvelope(user.id, { name: "Trip" });
      const detail = async (id: string) =>
        (await request("GET", `/envelopes/${id}`)).json();
      expect(await detail(trip.id)).not.toHaveProperty("otherEmergency");

      expect((await mark(request, fund.id)).statusCode).toBe(204);
      expect(await detail(fund.id)).toMatchObject({ emergency: true });
      expect(await detail(fund.id)).not.toHaveProperty("otherEmergency");
      expect(await detail(trip.id)).toMatchObject({
        emergency: false,
        otherEmergency: "Fund",
      });

      expect((await mark(request, trip.id)).statusCode).toBe(204);
      expect(await marked(request)).toEqual(["Trip"]);
    });

    it("is undone only by the envelope that has it", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const fund = await createTestEnvelope(user.id, { name: "Fund" });
      const trip = await createTestEnvelope(user.id, { name: "Trip" });
      await mark(request, fund.id);

      expect((await mark(request, trip.id, false)).statusCode).toBe(204);
      expect(await marked(request)).toEqual(["Fund"]);

      expect((await mark(request, fund.id, false)).statusCode).toBe(204);
      expect(await marked(request)).toEqual([]);
    });

    it("ends when it's archived, and doesn't come back when it's reopened", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const { id } = await createTestEnvelope(user.id);
      await mark(request, id);

      await request("PATCH", `/envelopes/${id}`, { archived: true });
      expect(await marked(request)).toEqual([]);
      const refused = await mark(request, id);
      expect(refused.statusCode).toBe(409);
      expect(refused.json().code).toBe("envelope_archived");

      await request("PATCH", `/envelopes/${id}`, { archived: false });
      expect(await marked(request)).toEqual([]);
      expect((await mark(request, id)).statusCode).toBe(204);
    });

    it("stays when something else about the envelope changes", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const { id } = await createTestEnvelope(user.id);
      await mark(request, id);

      await request("PATCH", `/envelopes/${id}`, { name: "Safety" });

      expect(await marked(request)).toEqual(["Safety"]);
    });

    it("goes away with the envelope, and with the account", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const first = await createTestEnvelope(user.id);
      await mark(request, first.id);
      const deleted = await request("DELETE", `/envelopes/${first.id}`);
      expect(deleted.statusCode).toBe(204);
      expect(await marked(request)).toEqual([]);

      const second = await createTestEnvelope(user.id);
      await mark(request, second.id);
      const account = await request("DELETE", "/me", {
        currentPassword: TEST_USER_PASSWORD,
      });
      expect(account.statusCode).toBe(204);
      expect(await prisma.envelope.count()).toBe(0);
    });

    it("answers 404 for someone else's envelope, and changes nothing", async () => {
      const owner = await createTestUser();
      const { id } = await createTestEnvelope(owner.id);
      const intruder = await createTestUser();

      expect((await mark(as(intruder.id), id)).statusCode).toBe(404);

      expect(
        await prisma.user.count({
          where: { emergencyEnvelopeId: { not: null } },
        }),
      ).toBe(0);
    });

    it("is each person's own in a shared envelope, and the others aren't told", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      const biaBefore = (
        await as(bia.id)("GET", `/envelopes/${biaPart.id}`)
      ).json();

      expect((await mark(as(olga.id), olgaPart.id)).statusCode).toBe(204);

      expect(await marked(as(olga.id))).toEqual(["Trip"]);
      expect(
        (await as(bia.id)("GET", `/envelopes/${biaPart.id}`)).json(),
      ).toEqual(biaBefore);
      // Nor is it up to the manager.
      expect((await mark(as(bia.id), biaPart.id)).statusCode).toBe(204);
      expect(await marked(as(bia.id))).toEqual(["Trip"]);
      expect(await marked(as(olga.id))).toEqual(["Trip"]);
    });
  });

  describe("the suggested goal", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-07-15T12:00:00Z"));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    const suggested = async (userId: string) =>
      (await overview(as(userId))).suggestedEmergencyGoal;

    const spend = (userId: string, amount: number, date: string) =>
      createTestTransaction(userId, { amount, date: new Date(date) });

    it("is 6 months of what's usually spent, going by the last 6 whole months", async () => {
      const user = await createTestUser();
      await spend(user.id, 90_000, "2025-12-31");
      await spend(user.id, 1000, "2026-01-01");
      await spend(user.id, 2000, "2026-04-10");
      await spend(user.id, 1000, "2026-06-10");
      await spend(user.id, 500.5, "2026-06-30");
      await spend(user.id, 90_000, "2026-07-01");

      // The middle one of 1000, 2000 and 1500.50.
      expect(await suggested(user.id)).toBe(9003);
    });

    it("needs 3 months of spending", async () => {
      const user = await createTestUser();
      await spend(user.id, 1000, "2026-05-10");
      await spend(user.id, 1000, "2026-06-10");
      await createTestTransaction(user.id, {
        type: "INCOME",
        amount: 5000,
        date: new Date("2026-04-10"),
      });

      expect(await suggested(user.id)).toBeUndefined();
    });

    it("isn't there for someone who already has one", async () => {
      const user = await createTestUser();
      for (const month of ["04", "05", "06"]) {
        await spend(user.id, 1000, `2026-${month}-10`);
      }
      expect(await suggested(user.id)).toBe(6000);

      const { id } = await createTestEnvelope(user.id);
      await mark(as(user.id), id);

      expect(await suggested(user.id)).toBeUndefined();
    });

    it("counts a card purchase when it was made, and not the bill or money put into envelopes", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const card = await createTestCreditCard(user.id, {
        limit: 10_000,
        closingDay: 10,
        dueDay: 20,
      });
      const { id } = await createTestEnvelope(user.id);
      for (const month of ["04", "05", "06"]) {
        await createTestTransaction(user.id, {
          creditCardId: card.id,
          paymentMethod: "CREDIT",
          amount: 100,
          date: new Date(`2026-${month}-05`),
        });
        await request("POST", `/envelopes/${id}/entries`, {
          kind: "deposit",
          amount: 700,
          date: `2026-${month}-06`,
        });
      }
      const bill = await prisma.creditCardBill.create({
        data: {
          creditCardId: card.id,
          cycleMonth: "2026-04",
          closingDate: new Date("2026-04-10"),
          dueDate: new Date("2026-04-20"),
        },
      });
      await prisma.transaction.create({
        data: {
          userId: user.id,
          type: "EXPENSE",
          category: "other",
          description: "Bill",
          amount: 100,
          date: new Date("2026-04-20"),
          creditCardBillId: bill.id,
        },
      });

      expect(await suggested(user.id)).toBe(600);
    });

    it("only counts the user's own part of shared expenses, paid or not", async () => {
      const user = await createTestUser();
      const friend = await createTestUser();
      for (const [month, status] of [
        ["04", "PENDING"],
        ["05", "PAID"],
        ["06", "DECLINED"],
      ] as const) {
        const expense = await spend(user.id, 300, `2026-${month}-10`);
        await createTestSharedExpense(expense, friend.id, {
          amount: 100,
          status,
        });
      }

      // 200, 200, and 300 for the one that was declined.
      expect(await suggested(user.id)).toBe(1200);
    });

    it("includes recurring expenses of months that were never opened", async () => {
      const user = await createTestUser();
      await createTestRecurringSeries(user.id, {
        amount: 1800,
        startDate: new Date("2026-03-05"),
      });

      expect(await suggested(user.id)).toBe(10_800);
      // Once each, from March to June.
      expect(
        await prisma.transaction.count({ where: { userId: user.id } }),
      ).toBe(4);
      expect(await suggested(user.id)).toBe(10_800);
      expect(
        await prisma.transaction.count({ where: { userId: user.id } }),
      ).toBe(4);
    });
  });
});

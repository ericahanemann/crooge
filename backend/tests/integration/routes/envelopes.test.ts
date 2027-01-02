import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../../src/app.ts";
import { MAX_MONEY } from "../../../src/http/schemas/common.ts";
import {
  createTestEnvelope,
  createTestTransaction,
  createTestUser,
  TEST_USER_PASSWORD,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

function as(userId: string) {
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` };
  return (method: Method, path: string, payload?: Record<string, unknown>) =>
    app.inject({ method, url: `/api/v1${path}`, headers, payload });
}

type Request = ReturnType<typeof as>;

async function newEnvelope(
  request: Request,
  body: Record<string, unknown> = {},
): Promise<string> {
  const response = await request("POST", "/envelopes", {
    name: "Trip",
    ...body,
  });
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

const deposit = (request: Request, id: string, amount: number, date: string) =>
  request("POST", `/envelopes/${id}/entries`, {
    kind: "deposit",
    amount,
    date,
  });

const withdraw = (
  request: Request,
  id: string,
  amount: number,
  date: string,
  everything?: boolean,
) =>
  request("POST", `/envelopes/${id}/entries`, {
    kind: "withdrawal",
    amount,
    date,
    everything,
  });

const detail = async (request: Request, id: string) =>
  (await request("GET", `/envelopes/${id}`)).json();

const month = async (request: Request, key: string) => ({
  summary: (await request("GET", `/transactions/summary?month=${key}`)).json(),
  items: (await request("GET", `/transactions?month=${key}`)).json().items,
});

describe("envelopes routes", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe("creating", () => {
    it("keeps a starting amount out of every month", async () => {
      const request = as((await createTestUser()).id);

      const response = await request("POST", "/envelopes", {
        name: "  Emergency fund ",
        starting: { amount: 8000, date: "2026-03-10" },
        goal: { amount: 10000, date: "2027-10-01" },
      });

      expect(response.statusCode).toBe(201);
      expect(response.json()).toEqual({
        id: expect.any(String),
        name: "Emergency fund",
        total: 8000,
        available: 8000,
        deposited: 8000,
        withdrawn: 0,
        taxed: 0,
        yielded: 0,
        goal: { amount: 10000, date: "2027-10-01" },
        archived: false,
        emergency: false,
      });
      const { summary, items } = await month(request, "2026-03");
      expect(items).toEqual([]);
      expect(summary).toEqual({
        balance: 0,
        income: 0,
        spent: 0,
        saved: 0,
        withdrawn: 0,
      });
    });

    it.each([
      ["no name", { name: " " }],
      [
        "a starting amount in the future",
        { name: "Trip", starting: { amount: 1, date: "2999-01-01" } },
      ],
      [
        "a goal date without an amount",
        { name: "Trip", goal: { date: "2027-01-01" } },
      ],
      [
        "an amount below a cent",
        { name: "Trip", starting: { amount: 0.001, date: "2026-03-10" } },
      ],
    ])("rejects %s", async (_case, body) => {
      const request = as((await createTestUser()).id);
      expect((await request("POST", "/envelopes", body)).statusCode).toBe(400);
    });
  });

  describe("the month", () => {
    it("lowers the balance by what was saved, without counting it as spent", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const date = new Date("2026-03-05");
      await createTestTransaction(user.id, {
        type: "INCOME",
        amount: 5000,
        date,
      });
      await createTestTransaction(user.id, { amount: 2000, date });
      const id = await newEnvelope(request);

      expect((await deposit(request, id, 1000, "2026-03-10")).statusCode).toBe(
        204,
      );

      const { summary, items } = await month(request, "2026-03");
      expect(summary).toEqual({
        balance: 2000,
        income: 5000,
        spent: 2000,
        saved: 1000,
        withdrawn: 0,
      });
      expect(items[0]).toMatchObject({
        description: "Trip",
        amount: -1000,
        date: "2026-03-10",
        readOnly: true,
        readOnlyReason: "envelope",
      });
    });

    it("raises the balance by what was taken out, without counting it as income", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, {
        starting: { amount: 3000, date: "2026-01-01" },
      });

      await withdraw(request, id, 1200, "2026-03-10");

      const { summary, items } = await month(request, "2026-03");
      expect(summary).toEqual({
        balance: 1200,
        income: 0,
        spent: 0,
        saved: 0,
        withdrawn: 1200,
      });
      expect(items).toHaveLength(1);
      expect(items[0]).toMatchObject({
        amount: 1200,
        readOnlyReason: "envelope",
      });
      expect(await detail(request, id)).toMatchObject({
        total: 1800,
        withdrawn: 1200,
      });
    });

    it("files deposits and withdrawals of every envelope under one system category", async () => {
      const request = as((await createTestUser()).id);
      const trip = await newEnvelope(request);
      const house = await newEnvelope(request, { name: "House" });
      await deposit(request, trip, 100, "2026-03-10");
      await deposit(request, house, 100, "2026-03-10");
      await withdraw(request, house, 50, "2026-03-11");

      const page = (await request("GET", "/transactions?month=2026-03")).json();
      expect(page.categories).toHaveLength(1);
      const categories: { label: string }[] = (
        await request("GET", "/categories")
      ).json();
      expect(categories.filter((c) => c.label === "Savings Envelope")).toEqual([
        expect.objectContaining({ id: page.categories[0], isSystem: true }),
      ]);
    });

    it("can't be changed from the month's side", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");
      const [{ id: transactionId }] = (await month(request, "2026-03")).items;

      const edited = await request("PATCH", `/transactions/${transactionId}`, {
        amount: 1,
      });
      const deleted = await request("DELETE", `/transactions/${transactionId}`);

      expect(edited.statusCode).toBe(409);
      expect(deleted.statusCode).toBe(409);
      expect((await detail(request, id)).total).toBe(100);
    });
  });

  describe("taking money out", () => {
    it("refuses more than there is", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");

      const response = await withdraw(request, id, 100.01, "2026-03-11");

      expect(response.statusCode).toBe(422);
      expect(response.json().code).toBe("insufficient_funds");
      expect((await month(request, "2026-03")).items).toHaveLength(1);
      expect((await detail(request, id)).total).toBe(100);
    });

    it("refuses money that wasn't there yet on that date", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");

      const tooEarly = await withdraw(request, id, 50, "2026-03-09");
      const sameDay = await withdraw(request, id, 50, "2026-03-10");

      expect(tooEarly.json().code).toBe("insufficient_funds");
      expect(sameDay.statusCode).toBe(204);
    });

    it("lets only one of two simultaneous withdrawals have the money", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");

      const responses = await Promise.all([
        withdraw(request, id, 80, "2026-03-11"),
        withdraw(request, id, 80, "2026-03-11"),
      ]);

      expect(responses.map((r) => r.statusCode).sort()).toEqual([204, 422]);
      expect((await detail(request, id)).total).toBe(20);
    });

    it.each([
      ["less than the total", 95, -5],
      ["more than the total", 103.5, 3.5],
      ["exactly the total", 100, 0],
    ])(
      "empties the envelope when %s arrived",
      async (_case, received, difference) => {
        const request = as((await createTestUser()).id);
        const id = await newEnvelope(request);
        await deposit(request, id, 100, "2026-03-10");

        const response = await withdraw(
          request,
          id,
          received,
          "2026-04-01",
          true,
        );

        expect(response.statusCode).toBe(204);
        expect(await detail(request, id)).toMatchObject({
          total: 0,
          withdrawn: received,
          yielded: difference,
        });
        expect((await month(request, "2026-04")).summary).toMatchObject({
          balance: received,
          withdrawn: received,
        });
      },
    );

    it("has nothing to empty in an empty envelope", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);

      const response = await withdraw(request, id, 50, "2026-03-10", true);

      expect(response.json().code).toBe("insufficient_funds");
      expect((await detail(request, id)).entries.total).toBe(0);
    });
  });

  describe("correcting the value", () => {
    it("records the difference as yield, outside the month", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, {
        starting: { amount: 8000, date: "2026-01-01" },
      });
      const setValue = (value: number, date: string) =>
        request("POST", `/envelopes/${id}/value`, { value, date });

      expect((await setValue(8086, "2026-02-01")).statusCode).toBe(204);
      expect((await setValue(8080, "2026-03-01")).statusCode).toBe(204);
      expect((await setValue(8080, "2026-03-02")).statusCode).toBe(204);

      const envelope = await detail(request, id);
      expect(envelope).toMatchObject({
        total: 8080,
        deposited: 8000,
        yielded: 80,
      });
      expect(envelope.entries).toEqual({
        total: 3,
        items: [
          expect.objectContaining({ kind: "adjustment", amount: -6 }),
          expect.objectContaining({ kind: "adjustment", amount: 86 }),
          expect.objectContaining({ kind: "starting", amount: 8000 }),
        ],
      });
      expect((await month(request, "2026-02")).items).toEqual([]);
    });
  });

  describe("changing the history", () => {
    async function envelopeWithDeposit(request: Request) {
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");
      const [entry] = (await detail(request, id)).entries.items;
      return { id, entry: `/envelopes/${id}/entries/${entry.id}` };
    }

    it("moves an edited deposit to its new amount and month", async () => {
      const request = as((await createTestUser()).id);
      const { id, entry } = await envelopeWithDeposit(request);

      const response = await request("PATCH", entry, {
        amount: 150,
        date: "2026-02-20",
      });

      expect(response.statusCode).toBe(204);
      expect((await detail(request, id)).total).toBe(150);
      expect((await month(request, "2026-03")).items).toEqual([]);
      expect((await month(request, "2026-02")).items).toMatchObject([
        { amount: -150, date: "2026-02-20" },
      ]);
    });

    it("keeps an edited withdrawal negative", async () => {
      const request = as((await createTestUser()).id);
      const { id } = await envelopeWithDeposit(request);
      await withdraw(request, id, 30, "2026-03-11");
      const [entry] = (await detail(request, id)).entries.items;

      await request("PATCH", `/envelopes/${id}/entries/${entry.id}`, {
        amount: 40,
        date: "2026-03-11",
      });

      expect((await detail(request, id)).total).toBe(60);
    });

    it("removes a deleted deposit from the month too", async () => {
      const request = as((await createTestUser()).id);
      const { id, entry } = await envelopeWithDeposit(request);

      expect((await request("DELETE", entry)).statusCode).toBe(204);
      expect((await detail(request, id)).total).toBe(0);
      expect((await month(request, "2026-03")).items).toEqual([]);
    });

    it("refuses to change or delete a deposit that was already taken out", async () => {
      const request = as((await createTestUser()).id);
      const { id, entry } = await envelopeWithDeposit(request);
      await withdraw(request, id, 80, "2026-03-15");

      for (const response of [
        await request("DELETE", entry),
        await request("PATCH", entry, { amount: 79, date: "2026-03-10" }),
        await request("PATCH", entry, { amount: 100, date: "2026-03-16" }),
      ]) {
        expect(response.statusCode).toBe(422);
        expect(response.json().code).toBe("insufficient_funds");
      }
      expect((await detail(request, id)).total).toBe(20);
      expect((await month(request, "2026-03")).summary.saved).toBe(100);
    });

    it("lets an adjustment be deleted, but not edited", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      const { id, entries } = await createTestEnvelope(user.id, {
        entries: [{ kind: "ADJUSTMENT", amount: 10, date: "2026-03-10" }],
      });
      const entry = `/envelopes/${id}/entries/${entries[0]?.id}`;

      const edited = await request("PATCH", entry, {
        amount: 20,
        date: "2026-03-10",
      });
      expect(edited.json().code).toBe("entry_not_editable");
      expect((await request("DELETE", entry)).statusCode).toBe(204);
    });

    it("refuses to hold more than an amount can be", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, MAX_MONEY, "2026-03-10");

      const response = await deposit(request, id, 1, "2026-03-11");

      expect(response.statusCode).toBe(422);
      expect(response.json().code).toBe("envelope_too_large");
    });
  });

  describe("the envelope itself", () => {
    it("renames its rows in the month, and replaces or removes the goal", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request, {
        goal: { amount: 500, date: "2027-01-01" },
      });
      await deposit(request, id, 100, "2026-03-10");

      await request("PATCH", `/envelopes/${id}`, {
        name: "Japan",
        goal: { amount: 900 },
      });
      expect(await detail(request, id)).toMatchObject({
        name: "Japan",
        goal: { amount: 900 },
      });
      expect((await detail(request, id)).goal).not.toHaveProperty("date");
      expect((await month(request, "2026-03")).items).toMatchObject([
        { description: "Japan" },
      ]);

      await request("PATCH", `/envelopes/${id}`, { goal: null });
      expect(await detail(request, id)).not.toHaveProperty("goal");
    });

    it("can only be archived empty, and then takes no changes until reopened", async () => {
      const request = as((await createTestUser()).id);
      const id = await newEnvelope(request);
      await deposit(request, id, 100, "2026-03-10");
      const archive = (archived: boolean) =>
        request("PATCH", `/envelopes/${id}`, { archived });

      expect((await archive(true)).json().code).toBe("envelope_not_empty");

      await withdraw(request, id, 100, "2026-03-11");
      expect((await archive(true)).statusCode).toBe(204);
      const [entry] = (await detail(request, id)).entries.items;
      for (const response of [
        await deposit(request, id, 10, "2026-03-12"),
        await request("DELETE", `/envelopes/${id}/entries/${entry.id}`),
        await request("POST", `/envelopes/${id}/value`, {
          value: 5,
          date: "2026-03-12",
        }),
      ]) {
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("envelope_archived");
      }
      expect((await month(request, "2026-03")).items).toHaveLength(2);

      expect((await archive(false)).statusCode).toBe(204);
      expect((await deposit(request, id, 10, "2026-03-12")).statusCode).toBe(
        204,
      );
    });

    it("takes its rows out of the month when deleted, and leaves the rest", async () => {
      const user = await createTestUser();
      const request = as(user.id);
      await createTestTransaction(user.id, { date: new Date("2026-03-05") });
      const id = await newEnvelope(request);
      const other = await newEnvelope(request, { name: "House" });
      await deposit(request, id, 100, "2026-03-10");
      await deposit(request, other, 70, "2026-03-10");

      expect((await request("DELETE", `/envelopes/${id}`)).statusCode).toBe(
        204,
      );

      expect((await request("GET", `/envelopes/${id}`)).statusCode).toBe(404);
      const { summary, items } = await month(request, "2026-03");
      expect(items).toHaveLength(2);
      expect(summary).toMatchObject({ saved: 70, spent: 100 });
    });
  });

  it("lists every envelope with its totals, and adds them up", async () => {
    const user = await createTestUser();
    const request = as(user.id);
    const other = await createTestUser();
    await createTestEnvelope(other.id, {
      entries: [{ kind: "STARTING", amount: 999, date: "2026-01-01" }],
    });
    await createTestEnvelope(user.id, {
      name: "Emergency",
      entries: [
        { kind: "STARTING", amount: 8000, date: "2026-01-01" },
        { kind: "ADJUSTMENT", amount: 86, date: "2026-02-01" },
      ],
    });
    await createTestEnvelope(user.id, {
      name: "Trip",
      entries: [
        { kind: "DEPOSIT", amount: 300, date: "2026-01-01" },
        { kind: "WITHDRAWAL", amount: -100, date: "2026-02-01" },
      ],
    });
    await createTestEnvelope(user.id, { name: "Old", archivedAt: new Date() });

    const body = (await request("GET", "/envelopes")).json();

    expect(body).toMatchObject({
      total: 8286,
      deposited: 8300,
      withdrawn: 100,
      yielded: 86,
      envelopes: [
        { name: "Emergency", total: 8086, archived: false },
        { name: "Trip", total: 200, archived: false },
        { name: "Old", total: 0, archived: true },
      ],
    });
  });

  it("returns the newest entries first, as many as asked for", async () => {
    const user = await createTestUser();
    const { id } = await createTestEnvelope(user.id, {
      entries: ["2026-01-01", "2026-03-01", "2026-02-01"].map((date) => ({
        kind: "DEPOSIT" as const,
        amount: 10,
        date,
      })),
    });

    const { entries } = (
      await as(user.id)("GET", `/envelopes/${id}?pageSize=2`)
    ).json();

    expect(entries.total).toBe(3);
    expect(entries.items.map((e: { date: string }) => e.date)).toEqual([
      "2026-03-01",
      "2026-02-01",
    ]);
  });

  it("answers 404 for someone else's envelope, whatever is asked, and changes nothing", async () => {
    const owner = await createTestUser();
    const { id, entries } = await createTestEnvelope(owner.id, {
      entries: [{ kind: "DEPOSIT", amount: 100, date: "2026-03-10" }],
    });
    const intruder = await createTestUser();
    const request = as(intruder.id);
    const own = await createTestEnvelope(intruder.id);
    const movement = { amount: 1, date: "2026-03-11" };
    const entry = entries[0]?.id;

    for (const response of [
      await request("GET", `/envelopes/${id}`),
      await request("PATCH", `/envelopes/${id}`, { name: "Mine" }),
      await request("DELETE", `/envelopes/${id}`),
      await deposit(request, id, 1, "2026-03-11"),
      await withdraw(request, id, 1, "2026-03-11"),
      await request("POST", `/envelopes/${id}/value`, {
        value: 0,
        date: "2026-03-11",
      }),
      await request("PATCH", `/envelopes/${id}/entries/${entry}`, movement),
      await request("DELETE", `/envelopes/${id}/entries/${entry}`),
      // Someone else's entry, reached through an envelope of their own.
      await request("PATCH", `/envelopes/${own.id}/entries/${entry}`, movement),
      await request("DELETE", `/envelopes/${own.id}/entries/${entry}`),
    ]) {
      expect(response.statusCode).toBe(404);
    }
    expect(await detail(as(owner.id), id)).toMatchObject({
      name: "Trip",
      total: 100,
    });
  });

  it("requires signing in", async () => {
    const response = await app.inject({ url: "/api/v1/envelopes" });
    expect(response.statusCode).toBe(401);
  });

  it("goes away with the account", async () => {
    const user = await createTestUser();
    const request = as(user.id);
    const id = await newEnvelope(request);
    await deposit(request, id, 100, "2026-03-10");

    const response = await request("DELETE", "/me", {
      currentPassword: TEST_USER_PASSWORD,
    });

    expect(response.statusCode).toBe(204);
    expect(await prisma.envelopeEntry.count()).toBe(0);
  });
});

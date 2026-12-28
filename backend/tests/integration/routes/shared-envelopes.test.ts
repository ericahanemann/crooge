import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../../src/app.ts";
import { todayInBrazil } from "../../../src/modules/envelopes/calendar.ts";
import {
  createTestEnvelope,
  createTestFriendship,
  createTestSharedEnvelope,
  createTestUser,
  TEST_USER_PASSWORD,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

type User = Awaited<ReturnType<typeof createTestUser>>;

function as({ id }: Pick<User, "id">) {
  const headers = { authorization: `Bearer ${app.jwt.sign({ sub: id })}` };
  return (
    method: "GET" | "POST" | "PATCH" | "DELETE",
    path: string,
    payload?: Record<string, unknown>,
  ) => app.inject({ method, url: `/api/v1${path}`, headers, payload });
}

const detail = async (user: User, id: string) =>
  (await as(user)("GET", `/envelopes/${id}`)).json();

const invitesOf = async (user: User) =>
  (await as(user)("GET", "/envelope-invites")).json();

const invite = (user: User, id: string, ...friends: User[]) =>
  as(user)("POST", `/envelopes/${id}/invites`, {
    friendIds: friends.map((friend) => friend.id),
  });

async function befriend(user: User, ...others: User[]) {
  for (const other of others) {
    await createTestFriendship(user.id, other.id, { status: "ACCEPTED" });
  }
}

/** Adds a third person, who only knows Olga. */
async function addCarla(olga: User, olgaPartId: string) {
  const carla = await createTestUser({ name: "Carla" });
  await befriend(olga, carla);
  await invite(olga, olgaPartId, carla);
  const [{ id }] = await invitesOf(carla);
  const response = await as(carla)(
    "POST",
    `/envelope-invites/${id}/accept`,
    {},
  );
  return { carla, carlaPartId: response.json().envelopeId as string };
}

describe("shared envelopes", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe("inviting and joining", () => {
    it("goes from a personal envelope to one with a part for each", async () => {
      const olga = await createTestUser({ name: "Olga" });
      const bia = await createTestUser({ name: "Bia" });
      await befriend(olga, bia);
      const { id } = (
        await as(olga)("POST", "/envelopes", {
          name: "Trip",
          starting: { amount: 3000, date: "2026-03-01" },
          goal: { amount: 10_000, date: "2027-10-01" },
        })
      ).json();

      expect((await invite(olga, id, bia)).statusCode).toBe(204);

      expect((await as(bia)("GET", "/me")).json()).toMatchObject({
        pendingEnvelopeInvites: 1,
      });
      const [pending] = await invitesOf(bia);
      expect(pending).toEqual({
        id: expect.any(String),
        name: "Trip",
        invitedBy: { id: olga.id, name: "Olga", avatarUrl: null },
      });
      expect((await detail(olga, id)).shared).toMatchObject({
        isManager: true,
        members: [{ isMe: true }],
        invites: [{ id: pending.id, user: { name: "Bia" } }],
      });

      const accepted = await as(bia)(
        "POST",
        `/envelope-invites/${pending.id}/accept`,
        { starting: { amount: 2000, date: "2026-02-01" } },
      );

      expect(accepted.statusCode).toBe(201);
      const biaPart = await detail(bia, accepted.json().envelopeId);
      expect(biaPart).toMatchObject({
        name: "Trip",
        total: 2000,
        goal: { amount: 10_000, date: "2027-10-01" },
        shared: {
          isManager: false,
          total: 5000,
          available: 5000,
          members: [
            {
              user: { name: "Olga" },
              isMe: false,
              isManager: true,
              total: 3000,
            },
            {
              user: { name: "Bia" },
              isMe: true,
              isManager: false,
              total: 2000,
            },
          ],
          invites: [],
        },
      });
      expect(await invitesOf(bia)).toEqual([]);
    });

    it("counts only one's own part in the total saved", async () => {
      const { olga } = await createTestSharedEnvelope({
        olga: {
          entries: [{ kind: "DEPOSIT", amount: 30, date: "2026-03-02" }],
        },
        bia: { entries: [{ kind: "DEPOSIT", amount: 20, date: "2026-03-02" }] },
      });

      const list = (await as(olga)("GET", "/envelopes")).json();

      expect(list.total).toBe(30);
      expect(list.months.at(-1).total).toBe(30);
      expect(list.envelopes).toMatchObject([
        { total: 30, shared: { total: 50 } },
      ]);
    });

    it("is only for friends with the same currency", async () => {
      const olga = await createTestUser();
      const stranger = await createTestUser();
      const abroad = await createTestUser({ currency: "USD" });
      await befriend(olga, abroad);
      const { id } = await createTestEnvelope(olga.id);

      expect((await invite(olga, id, stranger)).json().code).toBe(
        "not_friends",
      );
      expect((await invite(olga, id, abroad)).json().code).toBe(
        "currency_mismatch",
      );
      expect(await detail(olga, id)).not.toHaveProperty("shared");
    });

    it("checks again when accepting", async () => {
      const olga = await createTestUser();
      const bia = await createTestUser();
      await befriend(olga, bia);
      const { id } = await createTestEnvelope(olga.id);
      await invite(olga, id, bia);
      const [{ id: inviteId }] = await invitesOf(bia);
      await prisma.user.update({
        where: { id: bia.id },
        data: { currency: "EUR" },
      });

      const response = await as(bia)(
        "POST",
        `/envelope-invites/${inviteId}/accept`,
        {},
      );

      expect(response.json().code).toBe("currency_mismatch");
    });

    it("can't be accepted twice, not even at the same time", async () => {
      const olga = await createTestUser();
      const bia = await createTestUser();
      await befriend(olga, bia);
      const { id } = await createTestEnvelope(olga.id);
      await invite(olga, id, bia);
      const [{ id: inviteId }] = await invitesOf(bia);
      const accept = () =>
        as(bia)("POST", `/envelope-invites/${inviteId}/accept`, {});

      const responses = await Promise.all([accept(), accept()]);

      expect(responses.map((r) => r.statusCode).sort()).toEqual([201, 404]);
      expect(await prisma.envelope.count({ where: { userId: bia.id } })).toBe(
        1,
      );
    });

    it("stops at ten people, and leaves nothing half done", async () => {
      const olga = await createTestUser();
      const friends = [];
      for (let i = 0; i < 10; i++) friends.push(await createTestUser());
      await befriend(olga, ...friends);
      const { id } = await createTestEnvelope(olga.id);

      const response = await invite(olga, id, ...friends);

      expect(response.statusCode).toBe(422);
      expect(response.json().code).toBe("too_many_people");
      expect(await detail(olga, id)).not.toHaveProperty("shared");
      expect((await invite(olga, id, ...friends.slice(1))).statusCode).toBe(
        204,
      );
    });

    it.each(["declines", "is no longer wanted"])(
      "goes back to personal, goal included, when the only person %s",
      async (why) => {
        const olga = await createTestUser();
        const bia = await createTestUser();
        await befriend(olga, bia);
        const { id } = (
          await as(olga)("POST", "/envelopes", {
            name: "Trip",
            goal: { amount: 500 },
          })
        ).json();
        await invite(olga, id, bia);
        const [{ id: inviteId }] = await invitesOf(bia);

        const response = await as(why === "declines" ? bia : olga)(
          "DELETE",
          `/envelope-invites/${inviteId}`,
        );

        expect(response.statusCode).toBe(204);
        const envelope = await detail(olga, id);
        expect(envelope).not.toHaveProperty("shared");
        expect(envelope.goal).toEqual({ amount: 500 });
        expect(await prisma.sharedEnvelope.count()).toBe(0);
      },
    );
  });

  describe("what the others see", () => {
    it("is what was put in and taken out since they joined, and one amount for before", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        since: "2026-03-10",
        olga: {
          entries: [
            { kind: "STARTING", amount: 1000, date: "2026-01-01" },
            { kind: "WITHDRAWAL", amount: -300, date: "2026-02-01" },
            { kind: "ADJUSTMENT", amount: 5, date: "2026-02-02" },
            { kind: "DEPOSIT", amount: 200, date: "2026-03-15" },
            { kind: "ADJUSTMENT", amount: 7, date: "2026-03-16" },
            { kind: "WITHDRAWAL", amount: -50, date: "2026-03-17" },
          ],
        },
      });

      const { entries } = await detail(bia, biaPart.id);

      const person = { id: olga.id, name: "Olga", avatarUrl: null };
      expect(
        entries.items.map((line: Record<string, unknown>) => [
          line.kind,
          line.amount,
          line.date,
          line.person,
        ]),
      ).toEqual([
        ["withdrawal", -50, "2026-03-17", person],
        ["deposit", 200, "2026-03-15", person],
        ["starting", 705, "2026-03-10", person],
      ]);
      expect(entries.total).toBe(3);
      // Olga's own view keeps everything, and says when Bia came in.
      const own = await detail(olga, olgaPart.id);
      expect(own.entries.total).toBe(7);
      expect(own.entries.items).toContainEqual(
        expect.objectContaining({
          kind: "joined",
          date: "2026-03-10",
          person: expect.objectContaining({ name: "Bia" }),
        }),
      );
    });

    it("never includes how it yields, its taxes or anything about the account", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        olga: {
          entries: [{ kind: "DEPOSIT", amount: 10, date: "2026-03-02" }],
        },
      });
      await prisma.envelope.update({
        where: { id: olgaPart.id },
        data: { availableFrom: new Date("2031-05-05"), investment: "LCI_LCA" },
      });

      const response = await as(bia)("GET", `/envelopes/${biaPart.id}`);

      expect(response.body).not.toContain(olga.email);
      expect(response.body).not.toContain("2031-05-05");
      expect(response.body).not.toContain("lci_lca");
      expect(response.body).not.toContain(olgaPart.sharedEnvelopeId);
      expect(Object.keys(response.json().shared.members[0]).sort()).toEqual(
        ["isMe", "isManager", "total", "user"].sort(),
      );
    });

    it("doesn't open the others' parts to any request", async () => {
      const { bia, olgaPart } = await createTestSharedEnvelope({
        olga: {
          entries: [{ kind: "DEPOSIT", amount: 10, date: "2026-03-02" }],
        },
      });
      const entry = await prisma.envelopeEntry.findFirstOrThrow();
      const path = `/envelopes/${olgaPart.id}`;
      const movement = { amount: 1, date: "2026-03-03" };

      for (const response of [
        await as(bia)("GET", path),
        await as(bia)("PATCH", path, { name: "Mine" }),
        await as(bia)("DELETE", path),
        await as(bia)("POST", `${path}/entries`, {
          kind: "withdrawal",
          ...movement,
        }),
        await as(bia)("POST", `${path}/value`, {
          value: 0,
          date: "2026-03-03",
        }),
        await as(bia)("PATCH", `${path}/entries/${entry.id}`, movement),
        await as(bia)("DELETE", `${path}/entries/${entry.id}`),
        await invite(bia, olgaPart.id, bia),
        await as(bia)("DELETE", `${path}/members/${bia.id}`),
      ]) {
        expect(response.statusCode).toBe(404);
      }
    });
  });

  describe("managing it", () => {
    it("renames it for everyone, their months included, and sets everyone's goal", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      await as(bia)("POST", `/envelopes/${biaPart.id}/entries`, {
        kind: "deposit",
        amount: 100,
        date: "2026-03-10",
      });

      const response = await as(olga)("PATCH", `/envelopes/${olgaPart.id}`, {
        name: "Japan",
        goal: { amount: 900 },
      });

      expect(response.statusCode).toBe(204);
      expect(await detail(bia, biaPart.id)).toMatchObject({
        name: "Japan",
        goal: { amount: 900 },
        total: 100,
      });
      const month = (
        await as(bia)("GET", "/transactions?month=2026-03")
      ).json();
      expect(month.items).toMatchObject([{ description: "Japan" }]);
    });

    it("is only for the manager, while everyone sets how their own part yields", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      const carla = await createTestUser();
      await befriend(bia, carla);
      const path = `/envelopes/${biaPart.id}`;

      for (const response of [
        await as(bia)("PATCH", path, { name: "Mine" }),
        await as(bia)("PATCH", path, { goal: null }),
        await invite(bia, biaPart.id, carla),
        await as(bia)("DELETE", `${path}/members/${olga.id}`),
      ]) {
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("not_manager");
      }

      await as(bia)("PATCH", path, { availableFrom: "2027-01-01" });
      expect((await detail(bia, biaPart.id)).availableFrom).toBe("2027-01-01");
      expect(await detail(olga, olgaPart.id)).not.toHaveProperty(
        "availableFrom",
      );
    });

    it("can't be archived while shared", async () => {
      const { olga, olgaPart } = await createTestSharedEnvelope();
      const response = await as(olga)("PATCH", `/envelopes/${olgaPart.id}`, {
        archived: true,
      });
      expect(response.json().code).toBe("envelope_shared");
    });

    it("doesn't let anyone else answer or cancel an invitation", async () => {
      const { olga, bia, olgaPart } = await createTestSharedEnvelope();
      const carla = await createTestUser();
      await befriend(olga, carla);
      await invite(olga, olgaPart.id, carla);
      const [{ id }] = await invitesOf(carla);

      for (const response of [
        await as(bia)("DELETE", `/envelope-invites/${id}`),
        await as(bia)("POST", `/envelope-invites/${id}/accept`, {}),
        await as(olga)("POST", `/envelope-invites/${id}/accept`, {}),
      ]) {
        expect(response.statusCode).toBe(404);
      }
      expect(await invitesOf(carla)).toHaveLength(1);
    });
  });

  describe("leaving", () => {
    const deposit = (amount: number) => ({
      entries: [{ kind: "DEPOSIT" as const, amount, date: "2026-03-02" }],
    });

    it("keeps one's part as a personal envelope, and tells the others", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        olga: deposit(30),
        bia: deposit(20),
      });
      await addCarla(olga, olgaPart.id);

      const response = await as(bia)(
        "DELETE",
        `/envelopes/${biaPart.id}/members/${bia.id}`,
      );

      expect(response.statusCode).toBe(204);
      const own = await detail(bia, biaPart.id);
      expect(own).toMatchObject({ name: "Trip", total: 20 });
      expect(own).not.toHaveProperty("shared");
      const { shared, entries } = await detail(olga, olgaPart.id);
      expect(shared.total).toBe(30);
      expect(shared.members).toHaveLength(2);
      expect(entries.items[0]).toMatchObject({
        kind: "left",
        date: todayInBrazil(),
        person: { name: "Bia" },
      });
    });

    it("hands it over to whoever joined first when the manager goes", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      const { carla, carlaPartId } = await addCarla(olga, olgaPart.id);
      const dora = await createTestUser();
      await befriend(olga, dora);
      await invite(olga, olgaPart.id, dora);

      await as(olga)("DELETE", `/envelopes/${olgaPart.id}/members/${olga.id}`);

      expect((await detail(bia, biaPart.id)).shared.isManager).toBe(true);
      expect((await detail(carla, carlaPartId)).shared.isManager).toBe(false);
      // Bia may not even know Dora.
      expect(await invitesOf(dora)).toEqual([]);
    });

    it("makes it personal again for the last one, who keeps the goal", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        bia: deposit(20),
      });
      await as(olga)("PATCH", `/envelopes/${olgaPart.id}`, {
        goal: { amount: 900 },
      });

      await as(olga)("DELETE", `/envelopes/${olgaPart.id}/members/${bia.id}`);

      for (const envelope of [
        await detail(olga, olgaPart.id),
        await detail(bia, biaPart.id),
      ]) {
        expect(envelope).not.toHaveProperty("shared");
      }
      expect((await detail(olga, olgaPart.id)).goal).toEqual({ amount: 900 });
      expect(await detail(bia, biaPart.id)).toMatchObject({ total: 20 });
      expect(await prisma.sharedEnvelope.count()).toBe(0);
    });

    it("survives two people leaving at once", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      const { carla, carlaPartId } = await addCarla(olga, olgaPart.id);
      const leave = (user: User, id: string) =>
        as(user)("DELETE", `/envelopes/${id}/members/${user.id}`);

      const responses = await Promise.all([
        leave(olga, olgaPart.id),
        leave(bia, biaPart.id),
      ]);

      expect(responses.map((r) => r.statusCode)).toEqual([204, 204]);
      expect(await detail(carla, carlaPartId)).not.toHaveProperty("shared");
      expect(await prisma.sharedEnvelope.count()).toBe(0);
    });

    it("happens when the part is deleted, without touching the others'", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        olga: deposit(30),
        bia: deposit(20),
      });

      const response = await as(olga)("DELETE", `/envelopes/${olgaPart.id}`);

      expect(response.statusCode).toBe(204);
      expect(await detail(bia, biaPart.id)).toMatchObject({ total: 20 });
    });

    it("happens when the account is deleted", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope({
        bia: deposit(20),
      });
      const { carla, carlaPartId } = await addCarla(olga, olgaPart.id);
      // And an invitation in each direction, still unanswered.
      const own = await createTestEnvelope(olga.id, { name: "House" });
      await invite(olga, own.id, bia);
      const theirs = await createTestEnvelope(bia.id, { name: "Party" });
      await invite(bia, theirs.id, olga);

      const response = await as(olga)("DELETE", "/me", {
        currentPassword: TEST_USER_PASSWORD,
      });

      expect(response.statusCode).toBe(204);
      expect(await detail(bia, biaPart.id)).toMatchObject({
        total: 20,
        shared: { isManager: true },
      });
      const { entries } = await detail(carla, carlaPartId);
      expect(entries.items).toContainEqual(
        expect.objectContaining({ kind: "left", person: null }),
      );
      expect(await invitesOf(bia)).toEqual([]);
      expect(await detail(bia, theirs.id)).not.toHaveProperty("shared");
    });
  });

  describe("friendship and currency", () => {
    it("goes on after unfriending, but an open invitation doesn't", async () => {
      const { olga, bia, olgaPart, biaPart } = await createTestSharedEnvelope();
      const other = await createTestEnvelope(bia.id, { name: "Party" });
      await invite(bia, other.id, olga);
      const [friendship] = (await as(olga)("GET", "/friendships")).json();
      expect(friendship.sharedEnvelopes).toEqual(["Trip"]);

      await as(olga)("DELETE", `/friendships/${friendship.id}`);

      expect((await detail(olga, olgaPart.id)).shared.members).toHaveLength(2);
      expect((await detail(bia, biaPart.id)).shared.members).toHaveLength(2);
      expect(await invitesOf(olga)).toEqual([]);
      expect(await detail(bia, other.id)).not.toHaveProperty("shared");
    });

    it("keeps the currency from changing", async () => {
      const { bia, biaPart } = await createTestSharedEnvelope();
      const toEuros = () => as(bia)("PATCH", "/me", { currency: "EUR" });

      const refused = await toEuros();
      expect(refused.statusCode).toBe(409);
      expect(refused.json().code).toBe("shared_envelopes");

      await as(bia)("DELETE", `/envelopes/${biaPart.id}/members/${bia.id}`);
      expect((await toEuros()).statusCode).toBe(200);
    });
  });
});

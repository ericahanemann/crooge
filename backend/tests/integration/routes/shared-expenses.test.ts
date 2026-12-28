import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { app } from "../../../src/app.ts";
import {
  createTestFriendship,
  createTestSharedDinner,
  createTestSharedExpense,
  createTestSharedInstallments,
  createTestTransaction,
  createTestUser,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

type Item = { id: string; date: string; user: { name: string } };

function request(
  userId: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  payload?: Record<string, unknown>,
) {
  return app.inject({
    method,
    url: `/api/v1${url}`,
    headers: { authorization: `Bearer ${app.jwt.sign({ sub: userId })}` },
    payload,
  });
}

async function list(userId: string, query: string) {
  const response = await request(userId, "GET", `/shared-expenses?${query}`);
  expect(response.statusCode).toBe(200);
  return response.json() as { items: Item[]; total: number };
}

const ids = (page: { items: Item[] }) => page.items.map((item) => item.id);

async function pendingCount(userId: string) {
  const response = await request(userId, "GET", "/me");
  return response.json().pendingSharedExpenses as number;
}

async function statuses(friendId: string) {
  const rows = await prisma.sharedExpense.findMany({
    where: { friendId },
    orderBy: { date: "asc" },
  });
  return rows.map((row) => `${row.status} ${Number(row.amount)}`);
}

describe("shared expenses: lists and changes", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    vi.useRealTimers();
    await app.close();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-05-20T12:00:00Z"));
    await resetDatabase();
  });

  describe("GET /shared-expenses", () => {
    it("shows each person their own side of a due share", async () => {
      const { owner, friend, share } = await createTestSharedDinner();
      const common = {
        id: share.id,
        description: "Dinner",
        date: "2026-05-13",
        totalAmount: 200,
        amount: 100,
        status: "pending",
        canUndo: false,
      };

      expect((await list(friend.id, "direction=owed_by_me")).items).toEqual([
        { ...common, user: { id: owner.id, name: "Olga", avatarUrl: null } },
      ]);
      expect((await list(owner.id, "direction=owed_to_me")).items).toEqual([
        { ...common, user: { id: friend.id, name: "Bia", avatarUrl: null } },
      ]);
      expect((await list(friend.id, "direction=owed_to_me")).total).toBe(0);
      expect((await list(owner.id, "direction=owed_by_me")).total).toBe(0);
    });

    it("shows a stranger nothing", async () => {
      await createTestSharedDinner();
      const stranger = await createTestUser();

      for (const direction of ["owed_by_me", "owed_to_me"]) {
        const page = await list(stranger.id, `direction=${direction}`);
        expect(page.total).toBe(0);
      }
    });

    it("moves an installment from upcoming to due when its month starts, for both people", async () => {
      const { owner, friend, shares } = await createTestSharedInstallments();
      const [may, june, july] = shares.map((share) => share.id);
      const sides = [
        [friend.id, "owed_by_me"],
        [owner.id, "owed_to_me"],
      ] as const;

      for (const [userId, direction] of sides) {
        const query = `direction=${direction}`;
        vi.setSystemTime(new Date("2026-05-31T23:59:59Z"));
        expect(ids(await list(userId, query))).toEqual([may]);
        expect(ids(await list(userId, `${query}&view=upcoming`))).toEqual([
          june,
          july,
        ]);

        vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
        expect(ids(await list(userId, query))).toEqual([may, june]);
        expect(ids(await list(userId, `${query}&view=upcoming`))).toEqual([
          july,
        ]);
      }
    });

    it("lists a declined purchase once, however many installments it has", async () => {
      const { owner, shares } = await createTestSharedInstallments({
        status: "DECLINED",
      });

      const page = await list(owner.id, "direction=owed_to_me&view=declined");

      expect(page.total).toBe(1);
      expect(page.items).toMatchObject([
        { id: shares[0]?.id, installmentCurrent: 1, installmentTotal: 3 },
      ]);
    });

    it("lists paid shares apart, most recent expense first, a page at a time", async () => {
      const { friend, shares } = await createTestSharedInstallments({
        status: "PAID",
      });
      const query = "direction=owed_by_me&view=paid&pageSize=2";
      const [may, june, july] = shares.map((share) => share.id);

      expect((await list(friend.id, "direction=owed_by_me")).total).toBe(0);
      const first = await list(friend.id, query);
      expect(first.total).toBe(3);
      expect(ids(first)).toEqual([july, june]);
      expect(ids(await list(friend.id, `${query}&page=2`))).toEqual([may]);
    });
  });

  describe("GET /shared-expenses/summary", () => {
    it("totals what is due per person, without offsetting the two directions", async () => {
      const { owner, friend } = await createTestSharedInstallments();
      const theirs = await createTestTransaction(friend.id, {
        amount: 80,
        date: new Date("2026-05-02"),
      });
      await createTestSharedExpense(theirs, owner.id, { amount: 30.5 });
      const ana = await createTestUser({ name: "Ana" });
      const taxi = await createTestTransaction(owner.id, {
        amount: 40,
        date: new Date("2026-04-02"),
      });
      await createTestSharedExpense(taxi, ana.id, { amount: 20 });

      const response = await request(
        owner.id,
        "GET",
        "/shared-expenses/summary",
      );

      expect(response.statusCode).toBe(200);
      // Ana isn't even a friend: the debt doesn't depend on that.
      expect(response.json()).toMatchObject([
        { user: { name: "Ana" }, owedByMe: 0, owedToMe: 20, unpaidCount: 1 },
        { user: { name: "Bia" }, owedByMe: 30.5, owedToMe: 50, unpaidCount: 4 },
      ]);
    });

    it("ignores paid and declined shares", async () => {
      const { owner, expense } = await createTestSharedDinner({
        status: "PAID",
      });
      const other = await createTestUser();
      await createTestSharedExpense(expense, other.id, { status: "DECLINED" });

      const response = await request(
        owner.id,
        "GET",
        "/shared-expenses/summary",
      );

      expect(response.json()).toEqual([]);
    });
  });

  describe("GET /me pendingSharedExpenses", () => {
    it("counts what each person has to act on, and nothing upcoming", async () => {
      const { owner, friend } = await createTestSharedInstallments();
      expect(await pendingCount(friend.id)).toBe(1);
      expect(await pendingCount(owner.id)).toBe(0);
    });

    it("counts a declined purchase once, for its owner", async () => {
      const { owner, friend } = await createTestSharedInstallments({
        status: "DECLINED",
      });
      expect(await pendingCount(owner.id)).toBe(1);
      expect(await pendingCount(friend.id)).toBe(0);
    });

    it("is also on the other responses that return the profile", async () => {
      const { friend } = await createTestSharedDinner();
      const response = await request(friend.id, "PATCH", "/me", {
        name: "Beatriz",
      });
      expect(response.json().pendingSharedExpenses).toBe(1);
    });
  });

  describe("POST /shared-expenses/:id/decline", () => {
    it("declines the share and leaves the owner's expense alone", async () => {
      const { friend, expense, share } = await createTestSharedDinner();

      const response = await request(
        friend.id,
        "POST",
        `/shared-expenses/${share.id}/decline`,
      );

      expect(response.statusCode).toBe(204);
      expect(await statuses(friend.id)).toEqual(["DECLINED 100"]);
      expect(
        await prisma.transaction.findUnique({ where: { id: expense.id } }),
      ).toEqual(expense);
    });

    it("declines that installment and the later ones", async () => {
      const { friend, shares } = await createTestSharedInstallments();

      await request(
        friend.id,
        "POST",
        `/shared-expenses/${shares[1]?.id}/decline`,
      );

      expect(await statuses(friend.id)).toEqual([
        "PENDING 50",
        "DECLINED 50",
        "DECLINED 50",
      ]);
    });

    it("rejects a share that was already paid or declined", async () => {
      for (const status of ["PAID", "DECLINED"] as const) {
        const { friend, share } = await createTestSharedDinner({ status });
        const response = await request(
          friend.id,
          "POST",
          `/shared-expenses/${share.id}/decline`,
        );
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("share_not_open");
      }
    });
  });

  describe("PATCH /shared-expenses/:id", () => {
    it("resends a declined share, with the same amount or another", async () => {
      const { owner, friend, share } = await createTestSharedDinner({
        status: "DECLINED",
      });
      const url = `/shared-expenses/${share.id}`;

      const same = await request(owner.id, "PATCH", url, { amount: 100 });
      expect(same.statusCode).toBe(204);
      expect(await statuses(friend.id)).toEqual(["PENDING 100"]);

      await request(owner.id, "PATCH", url, { amount: 60 });
      expect(await statuses(friend.id)).toEqual(["PENDING 60"]);
    });

    it("applies to that installment and the later unpaid ones", async () => {
      const { owner, friend, shares } = await createTestSharedInstallments();
      await prisma.sharedExpense.update({
        where: { id: shares[2]?.id },
        data: { status: "PAID", settledBy: "FRIEND" },
      });

      const response = await request(
        owner.id,
        "PATCH",
        `/shared-expenses/${shares[1]?.id}`,
        { amount: 70 },
      );

      expect(response.statusCode).toBe(204);
      expect(await statuses(friend.id)).toEqual([
        "PENDING 50",
        "PENDING 70",
        "PAID 50",
      ]);
    });

    it("won't resend a share whose part was given to someone else meanwhile", async () => {
      const { owner, friend, expense, share } = await createTestSharedDinner({
        status: "DECLINED",
      });
      const other = await createTestUser();
      await createTestSharedExpense(expense, other.id, { amount: 150 });

      const response = await request(
        owner.id,
        "PATCH",
        `/shared-expenses/${share.id}`,
        { amount: 100 },
      );

      expect(response.statusCode).toBe(422);
      expect(response.json().code).toBe("shares_exceed_amount");
      expect(await statuses(friend.id)).toEqual(["DECLINED 100"]);
    });

    it("rejects a paid share, and one with someone who is no longer a friend", async () => {
      const { owner, share } = await createTestSharedDinner({ status: "PAID" });
      const url = `/shared-expenses/${share.id}`;

      const paid = await request(owner.id, "PATCH", url, { amount: 60 });
      expect(paid.statusCode).toBe(409);
      expect(paid.json().code).toBe("share_not_open");

      await prisma.sharedExpense.update({
        where: { id: share.id },
        data: { status: "PENDING", settledBy: null },
      });
      await prisma.friendship.deleteMany();
      const stranger = await request(owner.id, "PATCH", url, { amount: 60 });
      expect(stranger.statusCode).toBe(409);
      expect(stranger.json().code).toBe("not_friends");
    });
  });

  describe("DELETE /shared-expenses/:id", () => {
    it("drops that installment's share and the later ones, keeping the expense", async () => {
      const { owner, friend, shares } = await createTestSharedInstallments();

      const response = await request(
        owner.id,
        "DELETE",
        `/shared-expenses/${shares[1]?.id}`,
      );

      expect(response.statusCode).toBe(204);
      expect(await statuses(friend.id)).toEqual(["PENDING 50"]);
      expect(await prisma.transaction.count()).toBe(3);
    });

    it("rejects a paid share", async () => {
      const { owner, share } = await createTestSharedDinner({ status: "PAID" });
      const response = await request(
        owner.id,
        "DELETE",
        `/shared-expenses/${share.id}`,
      );
      expect(response.statusCode).toBe(409);
      expect(await prisma.sharedExpense.count()).toBe(1);
    });
  });

  it("returns 404 for the other person's actions, and for any action by a stranger", async () => {
    const { owner, friend, share } = await createTestSharedDinner();
    const stranger = await createTestUser();
    await createTestFriendship(owner.id, stranger.id, { status: "ACCEPTED" });
    const url = `/shared-expenses/${share.id}`;

    const attempts = [
      request(owner.id, "POST", `${url}/decline`),
      request(friend.id, "PATCH", url, { amount: 1 }),
      request(friend.id, "DELETE", url),
      request(stranger.id, "POST", `${url}/decline`),
      request(stranger.id, "PATCH", url, { amount: 1 }),
      request(stranger.id, "DELETE", url),
    ];

    for (const response of await Promise.all(attempts)) {
      expect(response.statusCode).toBe(404);
    }
    expect(await statuses(friend.id)).toEqual(["PENDING 100"]);
  });

  describe("PATCH /me currency", () => {
    it("is blocked for both people while a share is unpaid, even an upcoming one", async () => {
      const { owner, friend } = await createTestSharedDinner({
        date: "2026-09-01",
      });

      for (const user of [owner, friend]) {
        const response = await request(user.id, "PATCH", "/me", {
          currency: "USD",
        });
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("open_shared_expenses");

        const sameCurrency = await request(user.id, "PATCH", "/me", {
          currency: "BRL",
        });
        expect(sameCurrency.statusCode).toBe(200);
      }
    });

    it("is allowed once shares are paid or declined", async () => {
      const { owner } = await createTestSharedDinner({ status: "PAID" });
      const { friend } = await createTestSharedDinner({ status: "DECLINED" });

      for (const user of [owner, friend]) {
        const response = await request(user.id, "PATCH", "/me", {
          currency: "USD",
        });
        expect(response.statusCode).toBe(200);
      }
    });
  });
});

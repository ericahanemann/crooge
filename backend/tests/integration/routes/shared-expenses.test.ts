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

type List = { items: Item[]; total: number };
type Side = { due: List; upcoming: List; paid: List };

async function overview(userId: string, query = "") {
  const response = await request(userId, "GET", `/shared-expenses${query}`);
  expect(response.statusCode).toBe(200);
  return response.json() as {
    balances: unknown[];
    owedByMe: Side;
    owedToMe: Side & { declined: List };
  };
}

const ids = (list: List) => list.items.map((item) => item.id);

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

      const mine = await overview(friend.id);
      expect(mine.owedByMe.due).toEqual({
        items: [
          { ...common, user: { id: owner.id, name: "Olga", avatarUrl: null } },
        ],
        total: 1,
      });
      expect(mine.owedToMe.due.total).toBe(0);

      const theirs = await overview(owner.id);
      expect(theirs.owedToMe.due).toEqual({
        items: [
          { ...common, user: { id: friend.id, name: "Bia", avatarUrl: null } },
        ],
        total: 1,
      });
      expect(theirs.owedByMe.due.total).toBe(0);
    });

    it("shows a stranger nothing", async () => {
      await createTestSharedDinner();
      const stranger = await createTestUser();

      const empty = { items: [], total: 0 };
      const side = { due: empty, upcoming: empty, paid: empty };
      expect(await overview(stranger.id)).toEqual({
        balances: [],
        owedByMe: side,
        owedToMe: { ...side, declined: empty },
      });
    });

    it("moves an installment from upcoming to due when its month starts, for both people", async () => {
      const { owner, friend, shares } = await createTestSharedInstallments();
      const [may, june, july] = shares.map((share) => share.id);
      const sides = [
        [friend.id, "owedByMe"],
        [owner.id, "owedToMe"],
      ] as const;

      for (const [userId, side] of sides) {
        vi.setSystemTime(new Date("2026-05-31T23:59:59Z"));
        const before = (await overview(userId))[side];
        expect(ids(before.due)).toEqual([may]);
        expect(ids(before.upcoming)).toEqual([june, july]);
        expect([before.due.total, before.upcoming.total]).toEqual([1, 2]);

        vi.setSystemTime(new Date("2026-06-01T00:00:00Z"));
        const after = (await overview(userId))[side];
        expect(ids(after.due)).toEqual([may, june]);
        expect(ids(after.upcoming)).toEqual([july]);
        expect([after.due.total, after.upcoming.total]).toEqual([2, 1]);
      }
    });

    it("lists a declined purchase once, however many installments it has", async () => {
      const { owner, shares } = await createTestSharedInstallments({
        status: "DECLINED",
      });

      const { declined } = (await overview(owner.id)).owedToMe;

      expect(declined.total).toBe(1);
      expect(declined.items).toMatchObject([
        { id: shares[0]?.id, installmentCurrent: 1, installmentTotal: 3 },
      ]);
    });

    it("lists paid shares apart, most recent expense first, as many as asked for", async () => {
      const { friend, shares } = await createTestSharedInstallments({
        status: "PAID",
      });
      const [may, june, july] = shares.map((share) => share.id);

      const some = (await overview(friend.id, "?paidPageSize=2")).owedByMe;
      expect(some.due.total).toBe(0);
      expect(some.paid.total).toBe(3);
      expect(ids(some.paid)).toEqual([july, june]);

      const all = (await overview(friend.id)).owedByMe;
      expect(ids(all.paid)).toEqual([july, june, may]);

      const tooMany = await request(
        friend.id,
        "GET",
        "/shared-expenses?paidPageSize=101",
      );
      expect(tooMany.statusCode).toBe(400);
    });
  });

  describe("GET /shared-expenses balances", () => {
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

      const { balances } = await overview(owner.id);

      // Ana isn't even a friend: the debt doesn't depend on that.
      expect(balances).toMatchObject([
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

      expect((await overview(owner.id)).balances).toEqual([]);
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

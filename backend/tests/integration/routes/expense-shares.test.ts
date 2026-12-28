import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { app } from "../../../src/app.ts";
import { MAX_SHARES_PER_EXPENSE } from "../../../src/http/schemas/common.ts";
import {
  createTestCreditCard,
  createTestFriendship,
  createTestRecurringSeries,
  createTestSharedExpense,
  createTestTransaction,
  createTestUser,
  TEST_USER_PASSWORD,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

type Method = "GET" | "POST" | "PATCH" | "DELETE";
type ShareBody = {
  id: string;
  friend: { id: string; name: string };
  amount: number;
  status: string;
};
type TransactionBody = { id: string; date: string; shares?: ShareBody[] };

function request(
  userId: string,
  method: Method,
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

function postExpense(userId: string, overrides: Record<string, unknown>) {
  return request(userId, "POST", "/transactions", {
    type: "expense",
    description: "Dinner",
    amount: 200,
    date: "2026-05-13",
    category: "food",
    paymentMethod: "debit_pix",
    ...overrides,
  });
}

async function createFriend(
  userId: string,
  overrides: Parameters<typeof createTestUser>[0] = {},
) {
  const friend = await createTestUser(overrides);
  await createTestFriendship(userId, friend.id, { status: "ACCEPTED" });
  return friend;
}

/** One friend's stored shares, by date, as plain numbers. */
async function storedShares(friendId: string) {
  const rows = await prisma.sharedExpense.findMany({
    where: { friendId },
    orderBy: { date: "asc" },
  });
  return rows.map((row) => ({ ...row, amount: Number(row.amount) }));
}

const amounts = (shares: { amount: number }[]) => shares.map((s) => s.amount);

/** An owner with one friend and a R$300 purchase in 3 installments, each shared at R$50. */
async function sharedInstallments() {
  const owner = await createTestUser();
  const friend = await createFriend(owner.id, { name: "Bia" });
  const response = await postExpense(owner.id, {
    amount: 300,
    timing: "installments",
    installments: 3,
    shares: [{ friendId: friend.id, amount: 150 }],
  });
  expect(response.statusCode).toBe(201);
  const rows = response.json() as [
    TransactionBody,
    TransactionBody,
    TransactionBody,
  ];
  return { owner, friend, rows };
}

/** An owner with one friend and a R$200 expense shared at R$100. */
async function sharedExpense(
  overrides: Parameters<typeof createTestSharedExpense>[2] = {},
) {
  const owner = await createTestUser();
  const friend = await createFriend(owner.id, { name: "Bia" });
  const expense = await createTestTransaction(owner.id, {
    description: "Dinner",
    amount: 200,
    date: new Date("2026-05-13"),
    paymentMethod: "DEBIT_PIX",
  });
  const share = await createTestSharedExpense(expense, friend.id, {
    amount: 100,
    ...overrides,
  });
  return { owner, friend, expense, share };
}

describe("shares of an expense", () => {
  beforeAll(async () => {
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase();
  });

  describe("POST /transactions with shares", () => {
    it("shares a one-time expense with several friends, whichever side sent the friend request", async () => {
      const owner = await createTestUser();
      const bia = await createFriend(owner.id, { name: "Bia" });
      const ana = await createTestUser({ name: "Ana" });
      await createTestFriendship(ana.id, owner.id, { status: "ACCEPTED" });

      const response = await postExpense(owner.id, {
        shares: [
          { friendId: bia.id, amount: 80 },
          { friendId: ana.id, amount: 50.5 },
        ],
      });

      expect(response.statusCode).toBe(201);
      const [row] = response.json() as TransactionBody[];
      expect(row?.shares).toMatchObject([
        {
          friend: { id: ana.id, name: "Ana" },
          amount: 50.5,
          status: "pending",
        },
        { friend: { id: bia.id, name: "Bia" }, amount: 80, status: "pending" },
      ]);

      const [stored] = await storedShares(bia.id);
      expect(stored).toMatchObject({
        ownerId: owner.id,
        transactionId: row?.id,
        description: "Dinner",
        date: new Date("2026-05-13"),
        currency: "BRL",
      });
      expect(Number(stored?.totalAmount)).toBe(200);
    });

    it("gives every installment its own share, adding up to the friend's part", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);

      const response = await postExpense(owner.id, {
        amount: 100,
        timing: "installments",
        installments: 3,
        shares: [{ friendId: friend.id, amount: 50 }],
      });

      expect(response.statusCode).toBe(201);
      const shares = await storedShares(friend.id);
      expect(amounts(shares)).toEqual([16.66, 16.67, 16.67]);
      expect(shares.map((s) => s.date.toISOString().slice(0, 10))).toEqual([
        "2026-05-13",
        "2026-06-13",
        "2026-07-13",
      ]);
      expect(new Set(shares.map((s) => s.seriesId)).size).toBe(1);
      expect(new Set(shares.map((s) => s.transactionId)).size).toBe(3);
    });

    it("lets one friend owe the whole expense, but not a cent more", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);

      const whole = await postExpense(owner.id, {
        shares: [{ friendId: friend.id, amount: 200 }],
      });
      expect(whole.statusCode).toBe(201);

      const tooMuch = await postExpense(owner.id, {
        shares: [{ friendId: friend.id, amount: 200.01 }],
      });
      expect(tooMuch.statusCode).toBe(422);
      expect(tooMuch.json().code).toBe("shares_exceed_amount");
      expect(await prisma.transaction.count()).toBe(1);
    });

    it("rejects a stranger, a pending friend and an unknown id the same way, writing nothing", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);
      const stranger = await createTestUser();
      const pending = await createTestUser();
      await createTestFriendship(owner.id, pending.id);

      for (const friendId of [
        stranger.id,
        pending.id,
        crypto.randomUUID(),
        owner.id,
      ]) {
        const response = await postExpense(owner.id, {
          shares: [
            { friendId: friend.id, amount: 10 },
            { friendId, amount: 10 },
          ],
        });
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("not_friends");
      }
      expect(await prisma.transaction.count()).toBe(0);
      expect(await prisma.sharedExpense.count()).toBe(0);
    });

    it("rejects a friend who uses another currency", async () => {
      const owner = await createTestUser({ currency: "BRL" });
      const friend = await createFriend(owner.id, { currency: "USD" });

      const response = await postExpense(owner.id, {
        shares: [{ friendId: friend.id, amount: 100 }],
      });

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("currency_mismatch");
      expect(await prisma.transaction.count()).toBe(0);
    });

    it("rejects shares on a recurring expense, a repeated friend, an empty amount and too many friends with 400", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);
      const share = { friendId: friend.id, amount: 10 };

      for (const overrides of [
        { timing: "recurring", frequency: "monthly", shares: [share] },
        { shares: [share, share] },
        { shares: [{ ...share, amount: 0.001 }] },
        {
          shares: Array.from({ length: MAX_SHARES_PER_EXPENSE + 1 }, () => ({
            friendId: crypto.randomUUID(),
            amount: 1,
          })),
        },
      ]) {
        const response = await postExpense(owner.id, overrides);
        expect(response.statusCode).toBe(400);
      }
      expect(await prisma.transaction.count()).toBe(0);
    });
  });

  describe("reading shares", () => {
    it("lists an expense's shares to its owner, on the month and on the card, and never to the friend", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id, { name: "Bia" });
      const card = await createTestCreditCard(owner.id, {
        closingDay: 10,
        dueDay: 20,
      });
      const shares = [{ friendId: friend.id, amount: 60 }];
      await postExpense(owner.id, { shares });
      await postExpense(owner.id, {
        shares,
        date: "2026-05-05",
        paymentMethod: "credit",
        creditCardId: card.id,
      });
      await postExpense(owner.id, { description: "Not shared" });

      const month = await request(
        owner.id,
        "GET",
        "/transactions?month=2026-05",
      );
      const byDescription = new Map(
        month
          .json()
          .items.map((t: { description: string }) => [t.description, t]),
      );
      expect(byDescription.get("Dinner")).toMatchObject({
        shares: [{ friend: { name: "Bia" }, amount: 60, status: "pending" }],
      });
      expect(byDescription.get("Not shared")).not.toHaveProperty("shares");

      const onCard = await request(
        owner.id,
        "GET",
        `/credit-cards/${card.id}/transactions?month=2026-05`,
      );
      expect(onCard.json()).toMatchObject([{ shares: [{ amount: 60 }] }]);

      const friendMonth = await request(
        friend.id,
        "GET",
        "/transactions?month=2026-05",
      );
      expect(friendMonth.json().items).toEqual([]);
    });
  });

  describe("PATCH /transactions/:id on a shared one-time expense", () => {
    it("shares an existing expense", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);
      const expense = await createTestTransaction(owner.id, { amount: 200 });

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        { shares: [{ friendId: friend.id, amount: 100 }] },
      );

      expect(response.statusCode).toBe(200);
      expect(response.json().shares).toMatchObject([
        { friend: { id: friend.id }, amount: 100, status: "pending" },
      ]);
    });

    it("copies edits to the friend's unpaid share", async () => {
      const { owner, friend, expense } = await sharedExpense();

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        { description: "Pizza", amount: 180, date: "2026-05-14" },
      );

      expect(response.statusCode).toBe(200);
      const [share] = await storedShares(friend.id);
      expect(share).toMatchObject({
        description: "Pizza",
        date: new Date("2026-05-14"),
        amount: 100,
        status: "PENDING",
      });
      expect(Number(share?.totalAmount)).toBe(180);
    });

    it("leaves a paid share as it was agreed", async () => {
      const { owner, friend, expense } = await sharedExpense({
        status: "PAID",
      });

      const edited = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        { description: "Pizza" },
      );
      expect(edited.statusCode).toBe(200);

      const changedShare = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        { shares: [{ friendId: friend.id, amount: 50 }] },
      );
      expect(changedShare.statusCode).toBe(409);
      expect(changedShare.json().code).toBe("share_not_open");

      const dropped = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        { shares: [] },
      );
      expect(dropped.statusCode).toBe(200);

      expect(await storedShares(friend.id)).toMatchObject([
        { description: "Dinner", amount: 100, status: "PAID" },
      ]);
    });

    it("won't lower an expense below its shares, unless both go down together", async () => {
      const { owner, friend, expense } = await sharedExpense();
      const url = `/transactions/${expense.id}`;

      const tooLow = await request(owner.id, "PATCH", url, { amount: 99.99 });
      expect(tooLow.statusCode).toBe(422);
      expect(tooLow.json().code).toBe("shares_exceed_amount");
      const unchanged = await prisma.transaction.findUniqueOrThrow({
        where: { id: expense.id },
      });
      expect(Number(unchanged.amount)).toBe(200);

      const together = await request(owner.id, "PATCH", url, {
        amount: 80,
        shares: [{ friendId: friend.id, amount: 40 }],
      });
      expect(together.statusCode).toBe(200);
      expect(amounts(await storedShares(friend.id))).toEqual([40]);
    });

    it("counts what was already paid when adding another friend", async () => {
      const { owner, friend, expense } = await sharedExpense({
        status: "PAID",
        amount: 150,
      });
      const other = await createFriend(owner.id);

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${expense.id}`,
        {
          shares: [
            { friendId: friend.id, amount: 150 },
            { friendId: other.id, amount: 50.01 },
          ],
        },
      );

      expect(response.statusCode).toBe(422);
      expect(await storedShares(other.id)).toEqual([]);
    });

    it("replaces the unpaid shares with the given list", async () => {
      const { owner, friend, expense, share } = await sharedExpense();
      const other = await createFriend(owner.id, { name: "Caio" });
      const url = `/transactions/${expense.id}`;

      const both = await request(owner.id, "PATCH", url, {
        shares: [
          { friendId: friend.id, amount: 70 },
          { friendId: other.id, amount: 30 },
        ],
      });
      expect(both.json().shares).toMatchObject([
        // Same row: the friend may have it open on their screen.
        { id: share.id, amount: 70 },
        { friend: { id: other.id }, amount: 30 },
      ]);

      const one = await request(owner.id, "PATCH", url, {
        shares: [{ friendId: other.id, amount: 30 }],
      });
      expect(one.json().shares).toHaveLength(1);
      expect(await storedShares(friend.id)).toEqual([]);

      const none = await request(owner.id, "PATCH", url, { shares: [] });
      expect(none.json()).not.toHaveProperty("shares");
    });

    it("resends a declined share only when its amount changes", async () => {
      const { owner, friend, expense } = await sharedExpense({
        status: "DECLINED",
      });
      const url = `/transactions/${expense.id}`;

      const same = await request(owner.id, "PATCH", url, {
        description: "Pizza",
        shares: [{ friendId: friend.id, amount: 100 }],
      });
      expect(same.json().shares).toMatchObject([{ status: "declined" }]);

      const corrected = await request(owner.id, "PATCH", url, {
        shares: [{ friendId: friend.id, amount: 60 }],
      });
      expect(corrected.json().shares).toMatchObject([
        { amount: 60, status: "pending" },
      ]);
    });

    it("keeps shares with a removed friend, but won't change or add to them", async () => {
      const { owner, friend, expense } = await sharedExpense();
      const friendship = await prisma.friendship.findFirstOrThrow();
      const removed = await request(
        owner.id,
        "DELETE",
        `/friendships/${friendship.id}`,
      );
      expect(removed.statusCode).toBe(204);
      expect(amounts(await storedShares(friend.id))).toEqual([100]);
      const url = `/transactions/${expense.id}`;

      const untouched = await request(owner.id, "PATCH", url, {
        description: "Pizza",
        shares: [{ friendId: friend.id, amount: 100 }],
      });
      expect(untouched.statusCode).toBe(200);

      const changed = await request(owner.id, "PATCH", url, {
        shares: [{ friendId: friend.id, amount: 90 }],
      });
      expect(changed.statusCode).toBe(409);
      expect(changed.json().code).toBe("not_friends");

      const dropped = await request(owner.id, "PATCH", url, { shares: [] });
      expect(dropped.statusCode).toBe(200);
      expect(await storedShares(friend.id)).toEqual([]);
    });

    it("won't share an income or a recurring expense", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);
      const income = await createTestTransaction(owner.id, { type: "INCOME" });
      const { transaction: recurring } = await createTestRecurringSeries(
        owner.id,
      );

      for (const id of [income.id, recurring?.id]) {
        const response = await request(
          owner.id,
          "PATCH",
          `/transactions/${id}`,
          { shares: [{ friendId: friend.id, amount: 10 }] },
        );
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("sharing_not_supported");
      }
      expect(await prisma.sharedExpense.count()).toBe(0);
    });

    it("returns 404 to the friend, who can see the share but not the expense", async () => {
      const { friend, expense } = await sharedExpense();

      for (const method of ["PATCH", "DELETE"] as const) {
        const response = await request(
          friend.id,
          method,
          `/transactions/${expense.id}`,
          method === "PATCH" ? { shares: [] } : undefined,
        );
        expect(response.statusCode).toBe(404);
      }
      expect(await prisma.sharedExpense.count()).toBe(1);
    });

    it("doesn't let two edits at once exceed the total together", async () => {
      const owner = await createTestUser();
      const ana = await createFriend(owner.id);
      const bia = await createFriend(owner.id);
      const expense = await createTestTransaction(owner.id, { amount: 100 });
      const url = `/transactions/${expense.id}`;

      const responses = await Promise.all(
        [ana, bia].map((friend) =>
          request(owner.id, "PATCH", url, {
            amount: 100,
            shares: [{ friendId: friend.id, amount: 80 }],
          }),
        ),
      );

      for (const response of responses) {
        expect([200, 422]).toContain(response.statusCode);
      }
      const { _sum } = await prisma.sharedExpense.aggregate({
        _sum: { amount: true },
      });
      expect(Number(_sum.amount)).toBe(80);
    });
  });

  describe("PATCH /transactions/:id on a shared installment", () => {
    it("changes that installment and the later ones", async () => {
      const { owner, friend, rows } = await sharedInstallments();

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${rows[1].id}`,
        { shares: [{ friendId: friend.id, amount: 30 }] },
      );

      expect(response.statusCode).toBe(200);
      expect(amounts(await storedShares(friend.id))).toEqual([50, 30, 30]);
    });

    it("skips later installments that were already paid", async () => {
      const { owner, friend, rows } = await sharedInstallments();
      await prisma.sharedExpense.updateMany({
        where: { transactionId: rows[1].id },
        data: { status: "PAID", settledBy: "FRIEND" },
      });
      const url = `/transactions/${rows[0].id}`;

      await request(owner.id, "PATCH", url, {
        shares: [{ friendId: friend.id, amount: 30 }],
      });
      expect(amounts(await storedShares(friend.id))).toEqual([30, 50, 30]);

      await request(owner.id, "PATCH", url, { shares: [] });
      expect(await storedShares(friend.id)).toMatchObject([
        { amount: 50, status: "PAID" },
      ]);
    });

    it("doesn't let two edits at once, on different installments, exceed the later one together", async () => {
      const owner = await createTestUser();
      const ana = await createFriend(owner.id);
      const bia = await createFriend(owner.id);
      const created = await postExpense(owner.id, {
        amount: 300,
        timing: "installments",
        installments: 3,
      });
      const rows = created.json() as TransactionBody[];

      const responses = await Promise.all([
        request(owner.id, "PATCH", `/transactions/${rows[0]?.id}`, {
          shares: [{ friendId: ana.id, amount: 80 }],
        }),
        request(owner.id, "PATCH", `/transactions/${rows[1]?.id}`, {
          shares: [{ friendId: bia.id, amount: 80 }],
        }),
      ]);

      for (const response of responses) {
        expect([200, 422]).toContain(response.statusCode);
      }
      const totals = await prisma.sharedExpense.groupBy({
        by: ["transactionId"],
        _sum: { amount: true },
      });
      expect(totals.length).toBeGreaterThan(0);
      for (const total of totals) expect(Number(total._sum.amount)).toBe(80);
    });

    it("shares an existing purchase in full, following each installment's own amount", async () => {
      const owner = await createTestUser();
      const friend = await createFriend(owner.id);
      // 54.93 each, except the last one: 54.81.
      const created = await postExpense(owner.id, {
        amount: 1318.2,
        timing: "installments",
        installments: 24,
      });
      const [first] = created.json() as TransactionBody[];

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${first?.id}`,
        { shares: [{ friendId: friend.id, amount: 54.93 }] },
      );

      expect(response.statusCode).toBe(200);
      const shares = await storedShares(friend.id);
      expect(amounts(shares)).toEqual([...Array(23).fill(54.93), 54.81]);
      expect(new Set(shares.map((s) => s.seriesId)).size).toBe(1);
    });

    it("accepts a full split whose shares were rounded up, unchanged and with a new description", async () => {
      const owner = await createTestUser();
      const ana = await createFriend(owner.id);
      const bia = await createFriend(owner.id);
      const created = await postExpense(owner.id, {
        amount: 100,
        timing: "installments",
        installments: 3,
        shares: [
          { friendId: ana.id, amount: 50 },
          { friendId: bia.id, amount: 50 },
        ],
      });
      // 16.67 + 16.67 on an installment of 33.33.
      const second = (created.json() as TransactionBody[])[1];
      expect(amounts(second?.shares ?? [])).toEqual([16.67, 16.67]);

      const response = await request(
        owner.id,
        "PATCH",
        `/transactions/${second?.id}`,
        {
          description: "Sofa",
          shares: second?.shares?.map((share) => ({
            friendId: share.friend.id,
            amount: share.amount,
          })),
        },
      );

      expect(response.statusCode).toBe(200);
      expect(
        (await storedShares(ana.id)).map((share) => share.description),
      ).toEqual(["Dinner", "Sofa", "Dinner"]);
    });
  });

  describe("DELETE /transactions/:id on a shared expense", () => {
    it("removes what friends still owe and keeps what was paid", async () => {
      const { owner, friend, expense, share } = await sharedExpense({
        status: "PAID",
      });
      const income = await createTestTransaction(owner.id, {
        type: "INCOME",
        settledShareId: share.id,
      });
      const pending = await createFriend(owner.id);
      const declined = await createFriend(owner.id);
      await createTestSharedExpense(expense, pending.id, { amount: 10 });
      await createTestSharedExpense(expense, declined.id, {
        amount: 10,
        status: "DECLINED",
      });

      const response = await request(
        owner.id,
        "DELETE",
        `/transactions/${expense.id}`,
      );

      expect(response.statusCode).toBe(204);
      expect(await prisma.sharedExpense.findMany()).toMatchObject([
        { friendId: friend.id, status: "PAID", transactionId: null },
      ]);
      expect(
        await prisma.transaction.findUnique({ where: { id: income.id } }),
      ).not.toBeNull();
    });

    it("removes the shares of that installment and the later ones only", async () => {
      const { owner, friend, rows } = await sharedInstallments();

      const response = await request(
        owner.id,
        "DELETE",
        `/transactions/${rows[1].id}`,
      );

      expect(response.statusCode).toBe(204);
      const left = await storedShares(friend.id);
      expect(left.map((share) => share.transactionId)).toEqual([rows[0].id]);
    });
  });

  describe("DELETE /me with shares", () => {
    it.each(["owner", "friend"] as const)(
      "deletes the %s's shares and leaves the other person's payment as an ordinary transaction",
      async (leaving) => {
        const { owner, friend, share } = await sharedExpense({
          status: "PAID",
        });
        const income = await createTestTransaction(owner.id, {
          type: "INCOME",
          settledShareId: share.id,
        });
        const expense = await createTestTransaction(friend.id, {
          settledShareId: share.id,
        });
        const [leaver, keptId] =
          leaving === "owner" ? [owner, expense.id] : [friend, income.id];

        const response = await request(leaver.id, "DELETE", "/me", {
          currentPassword: TEST_USER_PASSWORD,
        });

        expect(response.statusCode).toBe(204);
        expect(await prisma.sharedExpense.count()).toBe(0);
        expect(
          await prisma.transaction.findUnique({ where: { id: keptId } }),
        ).toMatchObject({ settledShareId: null });
      },
    );
  });
});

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
  createTestCategory,
  createTestSharedDinner,
  createTestUser,
} from "../../setup/factories.ts";
import { prisma, resetDatabase } from "../../setup/test-db.ts";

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

/** A shared dinner, plus an expense category of the friend's to pay it under. */
async function dinner(
  overrides: Parameters<typeof createTestSharedDinner>[0] = {},
) {
  const scenario = await createTestSharedDinner(overrides);
  const { id: category } = await createTestCategory(scenario.friend.id);
  const url = `/shared-expenses/${scenario.share.id}`;
  const payment = { amount: 100, date: "2026-05-19", category };
  return {
    ...scenario,
    category,
    url,
    payment,
    pay: () => request(scenario.friend.id, "POST", `${url}/pay`, payment),
    receive: () =>
      request(scenario.owner.id, "POST", `${url}/receive`, {
        amount: 100,
        date: "2026-05-19",
      }),
  };
}

/** Every row a payment created, on both sides. */
function settlements() {
  return prisma.transaction.findMany({
    where: { settledShareId: { not: null } },
    orderBy: { type: "asc" },
  });
}

async function onlyShare() {
  return prisma.sharedExpense.findFirstOrThrow();
}

async function friendExpenseState(friendId: string) {
  const response = await request(
    friendId,
    "GET",
    "/shared-expenses?direction=owed_by_me&view=paid",
  );
  return response.json().items[0]?.friendExpense;
}

async function monthSummary(userId: string) {
  const response = await request(
    userId,
    "GET",
    "/transactions/summary?month=2026-05",
  );
  return response.json();
}

describe("shared expenses: payments", () => {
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

  describe("POST /shared-expenses/:id/pay", () => {
    it("creates the friend's expense and the owner's income", async () => {
      const { owner, friend, category, pay } = await dinner();

      expect((await pay()).statusCode).toBe(204);

      expect(await monthSummary(owner.id)).toEqual({
        balance: -100,
        income: 100,
        spent: 200,
      });
      expect(await monthSummary(friend.id)).toEqual({
        balance: -100,
        income: 0,
        spent: 100,
      });

      const friendMonth = await request(
        friend.id,
        "GET",
        "/transactions?month=2026-05",
      );
      expect(friendMonth.json().items).toMatchObject([
        {
          description: "Dinner",
          amount: -100,
          date: "2026-05-19",
          category,
          paymentMethod: "debit_pix",
          readOnly: true,
          readOnlyReason: "shared_expense",
        },
      ]);

      const income = await prisma.transaction.findFirstOrThrow({
        where: { userId: owner.id, type: "INCOME" },
      });
      expect(
        await prisma.category.findUnique({ where: { id: income.category } }),
      ).toMatchObject({ userId: owner.id, kind: "INCOME", isSystem: true });
    });

    it("shows as paid to both, undoable by both", async () => {
      const { owner, friend, pay } = await dinner();
      await pay();

      for (const [userId, direction] of [
        [friend.id, "owed_by_me"],
        [owner.id, "owed_to_me"],
      ] as const) {
        const response = await request(
          userId,
          "GET",
          `/shared-expenses?direction=${direction}&view=paid`,
        );
        const [item] = response.json().items;
        expect(item).toMatchObject({
          status: "paid",
          paidOn: "2026-05-19",
          canUndo: true,
        });
        expect(item).not.toHaveProperty("friendExpense");
      }
    });

    it("rejects an amount the owner has changed since, writing nothing", async () => {
      const { owner, url, pay } = await dinner();
      await request(owner.id, "PATCH", url, { amount: 120 });

      const response = await pay();

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("share_amount_changed");
      expect((await onlyShare()).status).toBe("PENDING");
      expect(await settlements()).toEqual([]);
    });

    it("rejects a category that isn't one of the friend's own expense categories, writing nothing", async () => {
      const { owner, friend, url, payment } = await dinner();
      const categories = await Promise.all([
        createTestCategory(owner.id),
        createTestCategory(friend.id, { kind: "INCOME" }),
        createTestCategory(friend.id, { isSystem: true }),
      ]);

      for (const category of categories) {
        const response = await request(friend.id, "POST", `${url}/pay`, {
          ...payment,
          category: category.id,
        });
        expect(response.statusCode).toBe(404);
        expect(response.json().code).toBe("category_not_found");
      }
      expect((await onlyShare()).status).toBe("PENDING");
      expect(await settlements()).toEqual([]);
    });

    it("rejects a future date, but accepts tomorrow for people ahead of UTC", async () => {
      const { friend, url, payment } = await dinner();
      const payOn = (date: string) =>
        request(friend.id, "POST", `${url}/pay`, { ...payment, date });

      expect((await payOn("2026-05-22")).statusCode).toBe(400);
      expect((await payOn("2026-05-21")).statusCode).toBe(204);
    });

    it("rejects a share that is already paid or declined", async () => {
      for (const status of ["PAID", "DECLINED"] as const) {
        const { pay } = await dinner({ status });
        const response = await pay();
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("share_not_open");
      }
      expect(await settlements()).toEqual([]);
    });

    it("rejects two people whose currencies no longer match", async () => {
      const { owner, pay } = await dinner();
      await prisma.user.update({
        where: { id: owner.id },
        data: { currency: "USD" },
      });

      const response = await pay();

      expect(response.statusCode).toBe(409);
      expect(response.json().code).toBe("currency_mismatch");
      expect((await onlyShare()).status).toBe("PENDING");
    });

    it("still works after the two stop being friends", async () => {
      const { pay } = await dinner();
      await prisma.friendship.deleteMany();
      expect((await pay()).statusCode).toBe(204);
    });

    it("registers one payment when both people do it at the same time", async () => {
      const { pay, receive } = await dinner();

      const responses = await Promise.all([pay(), receive(), pay(), receive()]);

      const codes = responses.map((response) => response.statusCode).sort();
      expect(codes).toEqual([204, 409, 409, 409]);
      const incomes = (await settlements()).filter((t) => t.type === "INCOME");
      expect(incomes).toHaveLength(1);
    });
  });

  describe("POST /shared-expenses/:id/receive", () => {
    it("creates only the owner's income and suggests the expense to the friend", async () => {
      const { owner, friend, receive } = await dinner();

      expect((await receive()).statusCode).toBe(204);

      expect(await settlements()).toMatchObject([
        { userId: owner.id, type: "INCOME" },
      ]);
      const due = await request(
        friend.id,
        "GET",
        "/shared-expenses?direction=owed_by_me",
      );
      expect(due.json().items).toMatchObject([
        { status: "paid", friendExpense: "suggested", canUndo: false },
      ]);
      const me = await request(friend.id, "GET", "/me");
      expect(me.json().pendingSharedExpenses).toBe(1);
    });

    it("lets the friend add the expense once, take it back and add it again", async () => {
      const { friend, url, category, receive } = await dinner();
      await receive();
      const add = () =>
        request(friend.id, "POST", `${url}/expense`, {
          date: "2026-05-18",
          category,
        });

      expect((await add()).statusCode).toBe(204);
      expect(await friendExpenseState(friend.id)).toBe("added");
      expect((await monthSummary(friend.id)).spent).toBe(100);

      const again = await add();
      expect(again.statusCode).toBe(409);
      expect(again.json().code).toBe("expense_already_added");

      const removed = await request(friend.id, "DELETE", `${url}/expense`);
      expect(removed.statusCode).toBe(204);
      expect(await friendExpenseState(friend.id)).toBe("suggested");
      // The owner still got their money.
      expect(await settlements()).toMatchObject([{ type: "INCOME" }]);

      const nothingLeft = await request(friend.id, "DELETE", `${url}/expense`);
      expect(nothingLeft.statusCode).toBe(404);
      expect((await add()).statusCode).toBe(204);
    });

    it("lets the friend dismiss the suggestion, and change their mind", async () => {
      const { friend, url, category, receive } = await dinner();
      await receive();

      const response = await request(
        friend.id,
        "POST",
        `${url}/dismiss-expense`,
      );

      expect(response.statusCode).toBe(204);
      expect(await friendExpenseState(friend.id)).toBe("dismissed");
      const me = await request(friend.id, "GET", "/me");
      expect(me.json().pendingSharedExpenses).toBe(0);

      const added = await request(friend.id, "POST", `${url}/expense`, {
        date: "2026-05-18",
        category,
      });
      expect(added.statusCode).toBe(204);
    });

    it("only offers that for a payment the owner registered", async () => {
      const { friend, url, category, pay } = await dinner();
      await pay();

      const responses = [
        await request(friend.id, "POST", `${url}/expense`, {
          date: "2026-05-18",
          category,
        }),
        await request(friend.id, "DELETE", `${url}/expense`),
        await request(friend.id, "POST", `${url}/dismiss-expense`),
      ];

      for (const response of responses) {
        expect(response.statusCode).toBe(409);
        expect(response.json().code).toBe("share_not_paid");
      }
      expect(await settlements()).toHaveLength(2);
    });
  });

  describe("POST /shared-expenses/:id/undo", () => {
    it.each(["owner", "friend"] as const)(
      "lets the %s undo what the friend paid, on both sides",
      async (who) => {
        const scenario = await dinner();
        await scenario.pay();

        const response = await request(
          scenario[who].id,
          "POST",
          `${scenario.url}/undo`,
        );

        expect(response.statusCode).toBe(204);
        expect(await settlements()).toEqual([]);
        expect(await onlyShare()).toMatchObject({
          status: "PENDING",
          settledBy: null,
        });
        expect((await scenario.pay()).statusCode).toBe(204);
      },
    );

    it("doesn't let the friend undo what the owner received, but does let the owner", async () => {
      const { owner, friend, url, category, receive } = await dinner();
      await receive();
      await request(friend.id, "POST", `${url}/expense`, {
        date: "2026-05-18",
        category,
      });

      const byFriend = await request(friend.id, "POST", `${url}/undo`);
      expect(byFriend.statusCode).toBe(404);
      expect(await settlements()).toHaveLength(2);

      const byOwner = await request(owner.id, "POST", `${url}/undo`);
      expect(byOwner.statusCode).toBe(204);
      expect(await settlements()).toEqual([]);
      expect((await onlyShare()).expensePromptOpen).toBe(false);
    });

    it("catches the share up with edits made to the expense while it was paid", async () => {
      const { owner, expense, url, pay } = await dinner();
      await pay();
      await request(owner.id, "PATCH", `/transactions/${expense.id}`, {
        description: "Pizza",
        amount: 180,
      });
      expect((await onlyShare()).description).toBe("Dinner");

      await request(owner.id, "POST", `${url}/undo`);

      const share = await onlyShare();
      expect(share.description).toBe("Pizza");
      expect(Number(share.totalAmount)).toBe(180);
    });

    it("removes the share when its expense is gone", async () => {
      const { owner, expense, url, pay } = await dinner();
      await pay();
      await request(owner.id, "DELETE", `/transactions/${expense.id}`);
      expect(await settlements()).toHaveLength(2);

      const response = await request(owner.id, "POST", `${url}/undo`);

      expect(response.statusCode).toBe(204);
      expect(await prisma.sharedExpense.count()).toBe(0);
      expect(await prisma.transaction.count()).toBe(0);
    });

    it("never leaves an unpaid share behind when the expense is deleted at the same time", async () => {
      for (let i = 0; i < 5; i++) {
        const { owner, expense, url, pay } = await dinner();
        await pay();

        const [undo, remove] = await Promise.all([
          request(owner.id, "POST", `${url}/undo`),
          request(owner.id, "DELETE", `/transactions/${expense.id}`),
        ]);

        expect(undo.statusCode).toBe(204);
        expect(remove.statusCode).toBe(204);
        expect(await prisma.sharedExpense.count()).toBe(0);
      }
    });

    it("rejects an unpaid share, and people whose currencies differ", async () => {
      const { owner, url, pay } = await dinner();

      const unpaid = await request(owner.id, "POST", `${url}/undo`);
      expect(unpaid.statusCode).toBe(409);
      expect(unpaid.json().code).toBe("share_not_paid");

      await pay();
      await request(owner.id, "PATCH", "/me", { currency: "USD" });
      const mismatch = await request(owner.id, "POST", `${url}/undo`);
      expect(mismatch.statusCode).toBe(409);
      expect(mismatch.json().code).toBe("currency_mismatch");
      expect(await settlements()).toHaveLength(2);
    });
  });

  it("won't edit or delete the rows of a payment directly", async () => {
    const { pay } = await dinner();
    await pay();

    for (const row of await settlements()) {
      const url = `/transactions/${row.id}`;
      const edited = await request(row.userId, "PATCH", url, {
        description: "Something else",
      });
      const deleted = await request(row.userId, "DELETE", url);
      expect(edited.statusCode).toBe(409);
      expect(deleted.statusCode).toBe(409);
    }
    expect(await settlements()).toHaveLength(2);
  });

  it("returns 404 for the other person's actions, and for any action by a stranger", async () => {
    const { owner, friend, url, payment } = await dinner();
    const stranger = await createTestUser();
    const { category, ...received } = payment;
    const expense = { date: payment.date, category };

    const attempts = [
      request(owner.id, "POST", `${url}/pay`, payment),
      request(friend.id, "POST", `${url}/receive`, received),
      request(owner.id, "POST", `${url}/expense`, expense),
      request(owner.id, "POST", `${url}/dismiss-expense`),
      request(stranger.id, "POST", `${url}/pay`, payment),
      request(stranger.id, "POST", `${url}/receive`, received),
      request(stranger.id, "POST", `${url}/undo`),
      request(stranger.id, "POST", `${url}/expense`, expense),
      request(stranger.id, "DELETE", `${url}/expense`),
      request(stranger.id, "POST", `${url}/dismiss-expense`),
    ];

    for (const response of await Promise.all(attempts)) {
      expect(response.statusCode).toBe(404);
    }
    expect((await onlyShare()).status).toBe("PENDING");
    expect(await settlements()).toEqual([]);
  });
});

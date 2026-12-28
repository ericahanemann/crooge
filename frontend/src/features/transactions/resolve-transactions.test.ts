import { describe, expect, it } from "vitest";
import type { Category, Transaction } from "@/lib/types";
import {
  resolveTransactionGroups,
  type TransactionLabels,
} from "./resolve-transactions";

const labels: TransactionLabels = {
  unknownCategory: "Unknown",
  creditCardBillCategory: "Card bill",
  sharedExpenseRepaymentCategory: "Repayment",
  envelopeCategory: "Mattress",
  saved: "Saved",
  fromSavings: "From savings",
  savings: "Mattress",
  shared: "Shared",
  sharedWith: (names) => `Shared with ${names}`,
  recurring: "Recurring",
  oneTime: "One-time",
  installment: (current, total) => `${current}/${total}`,
  billDescription: (card) => `${card} bill`,
};

const categories: Category[] = [
  {
    id: "food",
    kind: "expense",
    label: "Food",
    icon: "utensils",
    isFallback: false,
    isSystem: false,
  },
  {
    id: "bill",
    kind: "expense",
    label: "Credit Card Bill",
    icon: "banknote",
    isFallback: false,
    isSystem: true,
  },
  {
    id: "repayment",
    kind: "income",
    label: "Shared Expense Repayment",
    icon: "banknote",
    isFallback: false,
    isSystem: true,
  },
  {
    id: "envelope",
    kind: "expense",
    label: "Savings Envelope",
    icon: "piggy-bank",
    isFallback: false,
    isSystem: true,
  },
];

function tx(overrides: Partial<Transaction>): Transaction {
  return {
    id: "tx",
    date: "2026-03-10",
    category: "food",
    description: "Lunch",
    amount: -25,
    timing: "oneTime",
    readOnly: false,
    ...overrides,
  };
}

function resolve(transactions: Transaction[]) {
  return resolveTransactionGroups(transactions, {
    categories,
    currency: "BRL",
    locale: "en",
    labels,
  });
}

describe("resolveTransactionGroups", () => {
  it("groups by date, newest date first, keeping row order within a day", () => {
    const groups = resolve([
      tx({ id: "a", date: "2026-03-02" }),
      tx({ id: "b", date: "2026-03-10" }),
      tx({ id: "c", date: "2026-03-02" }),
    ]);

    expect(groups.map((g) => g.date)).toEqual(["2026-03-10", "2026-03-02"]);
    expect(groups[1]?.items.map((i) => i.id)).toEqual(["a", "c"]);
    expect(groups[0]?.formattedDate).toBe("Tuesday, March 10");
  });

  it("signs the formatted amount by direction and keeps `amount` unsigned", () => {
    const [group] = resolve([
      tx({ id: "out", amount: -25 }),
      tx({ id: "in", amount: 100 }),
    ]);

    const [expense, income] = group?.items ?? [];
    expect(expense).toMatchObject({ amount: 25, isIncome: false });
    expect(expense?.formattedAmount).toMatch(/^-R\$\s?25,00$/);
    expect(income).toMatchObject({ amount: 100, isIncome: true });
    expect(income?.formattedAmount).toMatch(/^\+R\$\s?100,00$/);
  });

  it("badges each timing, with the installment position", () => {
    const [group] = resolve([
      tx({ id: "one", timing: "oneTime" }),
      tx({ id: "rec", timing: "recurring" }),
      tx({
        id: "inst",
        timing: "installment",
        installmentCurrent: 2,
        installmentTotal: 6,
      }),
    ]);

    expect(group?.items.map((i) => i.badge)).toEqual([
      { label: "One-time", highlight: false },
      { label: "Recurring", highlight: false },
      { label: "2/6", highlight: true },
    ]);
  });

  it("translates a bill row's description and system category", () => {
    const [group] = resolve([
      tx({
        category: "bill",
        description: "Nubank",
        readOnly: true,
        readOnlyReason: "credit_card_bill",
      }),
    ]);

    expect(group?.items[0]).toMatchObject({
      description: "Nubank bill",
      categoryLabel: "Card bill",
      categoryIcon: "banknote",
    });
  });

  it("keeps a shared expense payment's own name, marks it as shared, and translates the income's system category", () => {
    const shared = {
      description: "Dinner",
      readOnly: true,
      readOnlyReason: "shared_expense" as const,
    };
    const [group] = resolve([
      tx({ ...shared, category: "repayment", amount: 100 }),
      tx({ ...shared, category: "food", amount: -100 }),
    ]);

    const badge = { label: "Shared", highlight: true };
    expect(group?.items).toMatchObject([
      { description: "Dinner", categoryLabel: "Repayment", badge },
      { description: "Dinner", categoryLabel: "Food", badge },
    ]);
  });

  it("shows money going in and out of envelopes without a sign, never as income", () => {
    const envelope = {
      category: "envelope",
      description: "Trip",
      readOnly: true,
      readOnlyReason: "envelope" as const,
    };
    const [group] = resolve([
      tx({ ...envelope, amount: -100 }),
      tx({ ...envelope, amount: 50 }),
    ]);

    const common = {
      description: "Trip",
      categoryIcon: "piggy-bank",
      isIncome: false,
      badge: { label: "Mattress", highlight: true },
    };
    expect(group?.items).toMatchObject([
      { ...common, categoryLabel: "Saved", formattedAmount: "R$100,00" },
      { ...common, categoryLabel: "From savings", formattedAmount: "R$50,00" },
    ]);
  });

  it("names the people an expense is shared with", () => {
    const share = { id: "s", amount: 10, status: "pending" as const };
    const [group] = resolve([
      tx({
        shares: [
          { ...share, friend: { id: "1", name: "Ana", avatarUrl: null } },
          { ...share, friend: { id: "2", name: "Bia", avatarUrl: null } },
        ],
      }),
      tx({}),
    ]);

    expect(group?.items.map((i) => i.sharedLabel)).toEqual([
      "Shared with Ana, Bia",
      undefined,
    ]);
  });

  it("falls back to the unknown label for a category that no longer exists", () => {
    const [group] = resolve([tx({ category: "deleted-id" })]);

    expect(group?.items[0]?.categoryLabel).toBe("Unknown");
  });
});

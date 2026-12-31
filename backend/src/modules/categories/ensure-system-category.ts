import type { Category, Prisma } from "../../generated/prisma/client.ts";

/**
 * Backend-managed, per-user, non-deletable categories (`Category.isSystem`)
 * for transactions the app creates by itself. Lazily created rather than
 * seeded at signup: by whatever first needs one, or by the first
 * `GET /categories` (see `withSystemCategories`). The stored label is only a
 * stable key — the frontend shows its own translated label for any `isSystem`
 * category instead (`resolveCategory` in
 * `frontend/src/features/categories/categories.ts`), so it follows the
 * user's language. That lookup goes by this label, so a new one has to be
 * added there too.
 */
const SYSTEM_CATEGORIES = {
  creditCardBill: {
    kind: "EXPENSE",
    label: "Credit Card Bill",
    icon: "banknote",
  },
  sharedExpenseRepayment: {
    kind: "INCOME",
    label: "Shared Expense Repayment",
    icon: "banknote",
  },
  // Used by deposits and withdrawals alike, so the month's category filter
  // lists envelopes once. `kind` has no meaning here, it's just required.
  envelope: {
    kind: "EXPENSE",
    label: "Savings Envelope",
    icon: "piggy-bank",
  },
} as const;

/**
 * Not a Prisma `upsert`: that runs as a lookup followed by an insert, so two
 * concurrent first calls (the Monthly page reads `GET /transactions` and
 * `GET /transactions/summary` in parallel, and both materialize overdue
 * bills) both saw no row, both inserted, and the loser 500'd on the unique
 * constraint. `createMany` with `skipDuplicates` is `INSERT ... ON CONFLICT
 * DO NOTHING`, which never fails on the race, and unlike catching the
 * error it doesn't abort the surrounding transaction when `client` is one.
 * The usual case (the category exists) is still a single query.
 */
export async function ensureSystemCategory(
  client: Prisma.TransactionClient,
  userId: string,
  key: keyof typeof SYSTEM_CATEGORIES,
): Promise<string> {
  const { kind, label, icon } = SYSTEM_CATEGORIES[key];
  const where = { userId_kind_label: { userId, kind, label } };

  const existing = await client.category.findUnique({
    where,
    select: { id: true },
  });
  if (existing) return existing.id;

  await client.category.createMany({
    data: { userId, kind, label, icon, isSystem: true },
    skipDuplicates: true,
  });

  const category = await client.category.findUniqueOrThrow({
    where,
    select: { id: true },
  });
  return category.id;
}

/**
 * The system categories missing from `categories`, a user's own list, are
 * created, and the complete list comes back. For `GET /categories`: the
 * Monthly page reads it in parallel with `GET /transactions`, which may be
 * creating the first of these at that very moment (a card's first bill
 * falling due), and the row would then name a category the list didn't have
 * yet ("Unknown category"). A user goes through the insert once.
 *
 * `reload` instead of adding the new rows here, because the other request
 * may have created some of them first.
 */
export async function withSystemCategories(
  client: Prisma.TransactionClient,
  userId: string,
  categories: Category[],
  reload: () => Promise<Category[]>,
): Promise<Category[]> {
  const missing = Object.values(SYSTEM_CATEGORIES).filter(
    ({ kind, label }) =>
      !categories.some((c) => c.kind === kind && c.label === label),
  );
  if (missing.length === 0) return categories;

  await client.category.createMany({
    data: missing.map((category) => ({ userId, isSystem: true, ...category })),
    skipDuplicates: true,
  });
  return reload();
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import type { CreditCard } from "../../../generated/prisma/client.ts";
import {
  errorResponseSchema,
  MAX_DESCRIPTION_LENGTH,
  MAX_ID_LENGTH,
  MAX_INSTALLMENTS,
  moneySchema,
  requiredText,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { getAvailableCredit } from "../../credit-cards/bill.ts";
import {
  type CardSchedule,
  cardSchedules,
  ensureBill,
  ensureBills,
  schedulesInclude,
} from "../../credit-cards/billing-cycle.ts";
import { sharesInputSchema } from "../../shared-expenses/schemas.ts";
import {
  assertCanShareWith,
  assertSharesFit,
  createShares,
} from "../../shared-expenses/shares.ts";
import {
  generateInstallments,
  type Occurrence,
} from "../generate-occurrences.ts";
import { transactionResponseSchema } from "../schemas.ts";
import { serializeTransaction } from "../serialize.ts";

const incomeBodySchema = z.object({
  type: z.literal("income"),
  description: requiredText(MAX_DESCRIPTION_LENGTH),
  amount: moneySchema.describe("Always positive; sign is implied by `type`."),
  date: z.iso.date(),
  category: requiredText(MAX_ID_LENGTH),
});

const expenseBodySchema = z.object({
  type: z.literal("expense"),
  description: requiredText(MAX_DESCRIPTION_LENGTH),
  amount: moneySchema.describe(
    "Always positive. For installments, this is the *total* purchase amount — it gets split across `installments` occurrences.",
  ),
  date: z.iso.date().describe("Date of the first (or only) occurrence."),
  category: requiredText(MAX_ID_LENGTH),
  paymentMethod: z.enum(["debit_pix", "credit"]),
  creditCardId: z
    .uuid()
    .optional()
    .describe(
      'Required, and must belong to the caller, when paymentMethod is "credit".',
    ),
  timing: z.enum(["one_time", "installments", "recurring"]).default("one_time"),
  installments: z
    .number()
    .int()
    .min(2)
    .max(MAX_INSTALLMENTS)
    .optional()
    .describe(
      'Number of installments. Required when timing is "installments".',
    ),
  frequency: z
    .enum(["monthly", "annual"])
    .optional()
    .describe(
      'Required when timing is "recurring". Creates a RecurringSeries rule plus its first occurrence; ' +
        "later occurrences materialize lazily as the months they fall in are read.",
    ),
  shares: sharesInputSchema
    .optional()
    .describe(
      "What each friend owes for this expense. For installments, each amount is the friend's part of the *total* purchase. " +
        "Not available for recurring expenses.",
    ),
});

const createTransactionBodySchema = z
  .discriminatedUnion("type", [incomeBodySchema, expenseBodySchema])
  .superRefine((data, ctx) => {
    if (data.type !== "expense") return;
    if (data.paymentMethod === "credit" && !data.creditCardId) {
      ctx.addIssue({
        code: "custom",
        path: ["creditCardId"],
        message: "required when paymentMethod is credit",
      });
    }
    if (
      data.timing === "installments" &&
      (data.installments === undefined || data.installments < 2)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["installments"],
        message: "must be at least 2",
      });
    }
    if (data.timing === "recurring" && !data.frequency) {
      ctx.addIssue({
        code: "custom",
        path: ["frequency"],
        message: "required when timing is recurring",
      });
    }
    if (data.timing === "recurring" && data.shares?.length) {
      ctx.addIssue({
        code: "custom",
        path: ["shares"],
        message: "recurring expenses can't be shared",
      });
    }
  })
  .describe(
    "Either an income (always one-time) or an expense (one-time, installment, or recurring; debit/pix or credit). " +
      "Installment expenses materialize one Transaction row per occurrence immediately, all sharing a groupId — see " +
      "`backend/README.md` for why there's no virtual projection or cron job. Recurring expenses instead create a " +
      "RecurringSeries rule plus one row for the first occurrence; later occurrences materialize lazily as they're " +
      "read, see `transactions/materialize-recurring-occurrences.ts`.",
  );

/**
 * Creates a transaction. For income, or a one-time expense, this creates
 * exactly one row. For an installment expense it creates one row per
 * occurrence (see `generate-occurrences.ts`), all sharing a `groupId`. For a
 * recurring expense it creates a `RecurringSeries` rule plus one row for the
 * first occurrence only — later occurrences materialize lazily, see
 * `materialize-recurring-occurrences.ts`. Every occurrence charged to a
 * credit card also gets its billing-cycle `CreditCardBill` row ensured to
 * exist via `modules/credit-cards/billing-cycle.ts#ensureBill(s)`.
 */
export async function createTransaction(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/transactions",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["transactions"],
        summary: "Create a transaction",
        security: [{ bearerAuth: [] }],
        body: createTransactionBodySchema,
        response: {
          201: z
            .array(transactionResponseSchema)
            .describe(
              "The created row(s) — more than one for installment expenses. Recurring expenses always return " +
                "exactly one row (the first occurrence); later occurrences materialize lazily on read.",
            ),
          404: errorResponseSchema.describe(
            "creditCardId doesn't exist or doesn't belong to the caller.",
          ),
          409: errorResponseSchema.describe(
            "Someone in `shares` isn't an accepted friend (`not_friends`) or uses another currency (`currency_mismatch`).",
          ),
          422: errorResponseSchema.describe(
            "The purchase's total amount exceeds the card's currently available credit (`credit_limit_exceeded`), or the shares add up to more than it (`shares_exceed_amount`).",
          ),
        },
      },
    },
    async (request, reply) => {
      const body = request.body;
      const userId = request.user.sub;
      const startDate = new Date(body.date);

      if (body.type === "income") {
        const transaction = await prisma.transaction.create({
          data: {
            userId,
            type: "INCOME",
            category: body.category,
            description: body.description,
            amount: body.amount,
            date: startDate,
            timing: "ONE_TIME",
          },
        });

        return reply.status(201).send([serializeTransaction(transaction)]);
      }

      let card: Pick<CreditCard, "id" | "limit"> | null = null;
      let schedules: CardSchedule[] = [];
      if (body.paymentMethod === "credit") {
        const found = await prisma.creditCard.findFirst({
          where: { id: body.creditCardId, userId, archivedAt: null },
          select: {
            id: true,
            limit: true,
            closingDay: true,
            dueDay: true,
            ...schedulesInclude,
          },
        });
        if (!found) {
          return reply.status(404).send({ message: "credit card not found" });
        }
        card = found;
        schedules = cardSchedules(found);

        const available = await getAvailableCredit(card, schedules);
        if (body.amount > available) {
          return reply.status(422).send({
            message: "purchase exceeds available credit",
            code: "credit_limit_exceeded",
          });
        }
      }

      const shares = body.shares ?? [];
      let shareCurrency: string | null = null;
      if (shares.length > 0) {
        assertSharesFit(shares, body.amount);
        shareCurrency = await assertCanShareWith(
          prisma,
          userId,
          shares.map((share) => share.friendId),
        );
      }

      const resolvedPaymentMethod =
        body.paymentMethod === "credit"
          ? ("CREDIT" as const)
          : ("DEBIT_PIX" as const);
      const resolvedCreditCardId =
        body.paymentMethod === "credit" ? body.creditCardId : undefined;

      if (body.timing === "recurring") {
        const frequency = body.frequency === "monthly" ? "MONTHLY" : "ANNUAL";

        const created = await prisma.$transaction(async (tx) => {
          const series = await tx.recurringSeries.create({
            data: {
              userId,
              category: body.category,
              description: body.description,
              amount: body.amount,
              frequency,
              paymentMethod: resolvedPaymentMethod,
              creditCardId: resolvedCreditCardId,
              startDate,
            },
          });

          if (resolvedCreditCardId && card) {
            await ensureBill(tx, resolvedCreditCardId, schedules, startDate);
          }

          const row = await tx.transaction.create({
            data: {
              userId,
              type: "EXPENSE",
              category: body.category,
              description: body.description,
              amount: body.amount,
              date: startDate,
              timing: "RECURRING",
              paymentMethod: resolvedPaymentMethod,
              creditCardId: resolvedCreditCardId,
              recurringSeriesId: series.id,
            },
          });

          return [row];
        });

        return reply.status(201).send(created.map(serializeTransaction));
      }

      let occurrences: Occurrence[];
      let groupId: string | undefined;

      if (body.timing === "installments" && body.installments !== undefined) {
        const generated = generateInstallments(
          body.amount,
          body.installments,
          startDate,
        );
        occurrences = generated.occurrences;
        groupId = generated.groupId;
      } else {
        occurrences = [{ date: startDate, amount: body.amount }];
      }

      const timing =
        body.timing === "installments"
          ? ("INSTALLMENT" as const)
          : ("ONE_TIME" as const);

      // Two or three queries total, however many installments: interactive
      // transactions time out after 5s, and one bill upsert + one insert per
      // installment against the remote prod database blew past that at 12.
      const created = await prisma.$transaction(async (tx) => {
        if (resolvedCreditCardId && card) {
          await ensureBills(
            tx,
            resolvedCreditCardId,
            schedules,
            occurrences.map((occurrence) => occurrence.date),
          );
        }

        const rows = await tx.transaction.createManyAndReturn({
          data: occurrences.map((occurrence) => ({
            userId,
            type: "EXPENSE" as const,
            category: body.category,
            description: body.description,
            amount: occurrence.amount,
            date: occurrence.date,
            timing,
            paymentMethod: resolvedPaymentMethod,
            installmentCurrent: occurrence.installmentCurrent,
            installmentTotal: occurrence.installmentTotal,
            groupId,
            creditCardId: resolvedCreditCardId,
          })),
        });

        // RETURNING order isn't guaranteed to match insert order.
        rows.sort((a, b) => a.date.getTime() - b.date.getTime());
        if (!shareCurrency) return rows;

        const sharesByExpense = await createShares(tx, {
          ownerId: userId,
          currency: shareCurrency,
          expenses: rows,
          shares,
        });
        return rows.map((row) => ({
          ...row,
          shares: sharesByExpense.get(row.id),
        }));
      });

      return reply.status(201).send(created.map(serializeTransaction));
    },
  );
}

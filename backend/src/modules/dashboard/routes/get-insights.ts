import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { todayInBrazil } from "../../envelopes/calendar.ts";
import { monthRange } from "../../transactions/month-range.ts";
import { ownExpenses } from "../../transactions/own-expenses.ts";
import {
  historyRange,
  typicalMonth,
} from "../../transactions/typical-spending.ts";
import { loadBestCard } from "../best-card.ts";
import {
  categoriesOffUsual,
  monthsSoFar,
  smallPurchaseLimit,
  smallPurchases,
} from "../habits.ts";
import { activeSeries, coveredBy, yearlyCosts } from "../recurring-costs.ts";
import { loadSavings } from "../savings.ts";
import { insightsResponseSchema } from "../schemas.ts";

/**
 * Everything on the dashboard below the headline, in one response: which
 * cards there are decides how they're laid out, so the page needs to know
 * about all of them before it can place one.
 */
export async function getInsights(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/dashboard/insights",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["dashboard"],
        summary: "Get what stands out in the caller's spending and savings",
        security: [{ bearerAuth: [] }],
        response: { 200: insightsResponseSchema },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const today = todayInBrazil();
      const currentMonth = today.slice(0, 7);
      const history = historyRange(currentMonth);

      const [expenses, series, card, savings] = await Promise.all([
        ownExpenses(userId, history.start, monthRange(currentMonth).end),
        activeSeries(userId),
        loadBestCard(userId, today),
        loadSavings(userId, currentMonth),
      ]);

      const pastExpenses = expenses.filter(({ date }) => date < currentMonth);
      const typicalSpending = typicalMonth(pastExpenses);
      const soFar = monthsSoFar(expenses, today);
      const limit = smallPurchaseLimit(pastExpenses);
      const small = soFar && limit && smallPurchases(soFar, limit);
      const { emergencyFund, yielded } = savings;

      return reply.status(200).send({
        emergencyFund: emergencyFund && {
          available: emergencyFund.available / 100,
          goal: inUnits(emergencyFund.goal),
          typicalSpending: inUnits(typicalSpending),
        },
        bestCard: card,
        offUsual:
          soFar && typicalSpending
            ? categoriesOffUsual(soFar, typicalSpending).map(
                ({ category, cents, usualCents }) => ({
                  category,
                  amount: cents / 100,
                  usual: usualCents / 100,
                }),
              )
            : [],
        recurring: yearlyCosts(series, today).map(
          ({ yearlyCents, ...cost }) => ({
            ...cost,
            yearlyCost: yearlyCents / 100,
          }),
        ),
        monthYield:
          yielded > 0
            ? { amount: yielded / 100, covers: coveredBy(yielded, series) }
            : undefined,
        smallPurchases: small
          ? {
              count: small.count,
              total: small.cents / 100,
              limit: small.limit / 100,
              usual: small.usualCents / 100,
            }
          : undefined,
      });
    },
  );
}

const inUnits = (cents: number | undefined) =>
  cents === undefined ? undefined : cents / 100;

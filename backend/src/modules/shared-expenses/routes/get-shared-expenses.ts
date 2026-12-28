import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { getOverview, MAX_LISTED_SHARES } from "../overview.ts";
import { sharedExpensesOverviewSchema } from "../schemas.ts";

const querySchema = z.object({
  paidPageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_LISTED_SHARES)
    .default(20)
    .describe(
      "How many paid shares to return on each side. Raise it to load more.",
    ),
});

/** What the caller owes and is owed, in one response. See `overview.ts` for why it isn't one endpoint per list. */
export async function getSharedExpenses(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/shared-expenses",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Get what the caller owes and is owed",
        security: [{ bearerAuth: [] }],
        querystring: querySchema,
        response: { 200: sharedExpensesOverviewSchema },
      },
    },
    async (request, reply) => {
      const { paidPageSize } = request.query;
      return reply
        .status(200)
        .send(await getOverview(request.user.sub, paidPageSize));
    },
  );
}

import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { addFriendExpense } from "../payments.ts";
import { friendCategorySchema, paymentDateSchema } from "../schemas.ts";

const bodySchema = z.object({
  date: paymentDateSchema,
  category: friendCategorySchema,
});

export async function addMatchingExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/expense",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Add the expense for a share its owner marked as received",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person. With `category_not_found`: the category is not one the caller can file an expense under.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_paid`: the payment was undone, or the caller registered it themselves. `expense_already_added`. `currency_mismatch`: the two people no longer use the same currency.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { date, category } = request.body;

      await prisma.$transaction((tx) =>
        addFriendExpense(tx, userId, id, { date: new Date(date), category }),
      );

      return reply.status(204).send();
    },
  );
}

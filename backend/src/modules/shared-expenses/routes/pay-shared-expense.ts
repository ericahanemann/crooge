import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { payShare } from "../payments.ts";
import {
  expectedAmountSchema,
  friendCategorySchema,
  paymentDateSchema,
} from "../schemas.ts";

const bodySchema = z.object({
  amount: expectedAmountSchema,
  date: paymentDateSchema,
  category: friendCategorySchema,
});

/** Creates the caller's expense and, in the owner's account, the matching income. */
export async function paySharedExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/pay",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Register that the caller paid a share they owe",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person. With `category_not_found`: the category is not one the caller can file an expense under.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_open`: it was already paid or declined. `share_amount_changed`: `amount` is no longer its amount. `currency_mismatch`: the two people no longer use the same currency.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { amount, date, category } = request.body;

      await prisma.$transaction((tx) =>
        payShare(tx, userId, id, { amount, date: new Date(date), category }),
      );

      return reply.status(204).send();
    },
  );
}

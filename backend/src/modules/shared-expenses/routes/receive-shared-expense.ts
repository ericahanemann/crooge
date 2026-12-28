import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { receiveShare } from "../payments.ts";
import { expectedAmountSchema, paymentDateSchema } from "../schemas.ts";

const bodySchema = z.object({
  amount: expectedAmountSchema,
  date: paymentDateSchema,
});

/** Creates the caller's income. The friend is only offered to add the matching expense. */
export async function receiveSharedExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/receive",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Register that a share the caller is owed was paid",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person.",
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
      const { amount, date } = request.body;

      await prisma.$transaction((tx) =>
        receiveShare(tx, userId, id, { amount, date: new Date(date) }),
      );

      return reply.status(204).send();
    },
  );
}

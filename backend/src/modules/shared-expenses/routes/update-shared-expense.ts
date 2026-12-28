import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { shareAmountSchema } from "../schemas.ts";
import { changeShare } from "../shares.ts";

const bodySchema = z.object({
  amount: shareAmountSchema.describe(
    "The new amount. Sending the current one resends a declined share as it was.",
  ),
});

/** For an installment, also applies to the later unpaid ones. */
export async function updateSharedExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/shared-expenses/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary:
          "Change the amount of a share the caller is owed, or resend a declined one",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        body: bodySchema,
        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_open`: it was already paid. `not_friends`: the two are no longer friends. `currency_mismatch`: the two people no longer use the same currency.",
          ),
          422: errorResponseSchema.describe(
            "`shares_exceed_amount`: the expense's shares would add up to more than it.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const { amount } = request.body;

      await prisma.$transaction((tx) => changeShare(tx, userId, id, amount));

      return reply.status(204).send();
    },
  );
}

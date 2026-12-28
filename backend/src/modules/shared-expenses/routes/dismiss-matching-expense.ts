import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { dismissFriendExpense } from "../payments.ts";

export async function dismissMatchingExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/dismiss-expense",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary:
          "Dismiss the suggestion to add the expense for a received share",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,

        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_paid`: the payment was undone, or the caller registered it themselves.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      await prisma.$transaction((tx) => dismissFriendExpense(tx, userId, id));

      return reply.status(204).send();
    },
  );
}

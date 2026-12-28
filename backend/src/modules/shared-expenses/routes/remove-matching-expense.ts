import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { removeFriendExpense } from "../payments.ts";

export async function removeMatchingExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/shared-expenses/:id/expense",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Take back the expense added for a received share",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,

        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person. Also when there is no expense to take back.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_paid`: the payment was undone, or the caller registered it themselves (undo it instead).",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      await prisma.$transaction((tx) => removeFriendExpense(tx, userId, id));

      return reply.status(204).send();
    },
  );
}

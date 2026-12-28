import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { undoPayment } from "../payments.ts";

/** Removes the income and expense it created and reopens the share, or removes the share if its expense was deleted. */
export async function undoSharedExpensePayment(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/undo",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Undo the payment of a share",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,

        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or its owner registered the payment and the caller is the friend.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_paid`. `currency_mismatch`: the two people no longer use the same currency.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      await prisma.$transaction((tx) => undoPayment(tx, userId, id));

      return reply.status(204).send();
    },
  );
}

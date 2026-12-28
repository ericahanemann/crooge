import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { declineShare } from "../shares.ts";

/** For an installment, also declines the later unpaid ones. */
export async function declineSharedExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().post(
    "/shared-expenses/:id/decline",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Decline a share the caller owes",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,

        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_open`: it was already paid or declined.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      await prisma.$transaction((tx) => declineShare(tx, userId, id));

      return reply.status(204).send();
    },
  );
}

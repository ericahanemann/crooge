import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { dropShare } from "../shares.ts";

/** Leaves the expense itself alone. For an installment, also drops the later unpaid ones. */
export async function deleteSharedExpense(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().delete(
    "/shared-expenses/:id",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["shared-expenses"],
        summary: "Drop a share the caller is owed",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,

        response: {
          204: z.void(),
          404: errorResponseSchema.describe(
            "No share with this id, or the action belongs to the other person.",
          ),
          409: errorResponseSchema.describe(
            "`share_not_open`: it was already paid.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;

      await prisma.$transaction((tx) => dropShare(tx, userId, id));

      return reply.status(204).send();
    },
  );
}

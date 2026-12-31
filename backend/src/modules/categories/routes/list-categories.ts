import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../../../lib/prisma.ts";
import { withSystemCategories } from "../ensure-system-category.ts";
import {
  categoryKindSchema,
  categoryResponseSchema,
  KIND_TO_DB,
} from "../schemas.ts";
import { serializeCategory } from "../serialize.ts";

const querySchema = z.object({
  kind: categoryKindSchema
    .optional()
    .describe("Filter to just expense or income categories. Omit for both."),
});

/**
 * Lists the caller's categories, oldest first, the backend-managed ones
 * (`isSystem`) included.
 */
export async function listCategories(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/categories",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["categories"],
        summary: "List categories",
        security: [{ bearerAuth: [] }],
        querystring: querySchema,
        response: { 200: z.array(categoryResponseSchema) },
      },
    },
    async (request, reply) => {
      const { kind } = request.query;

      const load = () =>
        prisma.category.findMany({
          where: { userId: request.user.sub },
          orderBy: { createdAt: "asc" },
        });

      // Filtered here and not in the query, so that the check for missing
      // system categories always sees both kinds. It's a few dozen rows.
      const categories = (
        await withSystemCategories(prisma, request.user.sub, await load(), load)
      ).filter((category) => !kind || category.kind === KIND_TO_DB[kind]);

      return reply.status(200).send(categories.map(serializeCategory));
    },
  );
}

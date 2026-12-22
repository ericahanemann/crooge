import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import {
  errorResponseSchema,
  idParamSchema,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { getBillAmounts } from "../bill.ts";
import {
  cardSchedules,
  cycleDateFilter,
  getCycleForDate,
  schedulesInclude,
} from "../billing-cycle.ts";
import {
  creditCardBillsPageResponseSchema,
  listCreditCardBillsQuerySchema,
} from "../schemas.ts";
import { serializeCreditCardBill } from "../serialize-bill.ts";

/**
 * Paginated billing cycles the card has ever had a row for (past, current,
 * and any future ones already touched by a transaction or an early
 * payment), most recent cycle first — so page 1 always covers current +
 * future + trailing history, the slice every existing UI actually needs.
 */
export async function listCreditCardBills(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().get(
    "/credit-cards/:id/bills",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["credit-cards"],
        summary: "List a card's bills",
        security: [{ bearerAuth: [] }],
        params: idParamSchema,
        querystring: listCreditCardBillsQuerySchema,
        response: {
          200: creditCardBillsPageResponseSchema,
          404: errorResponseSchema,
        },
      },
    },
    async (request, reply) => {
      const { id } = request.params;
      const { page, pageSize, from } = request.query;

      const card = await prisma.creditCard.findFirst({
        where: { id, userId: request.user.sub },
        include: schedulesInclude,
      });
      if (!card) {
        return reply.status(404).send({ message: "credit card not found" });
      }

      const schedules = cardSchedules(card);
      const { cycleMonth: currentCycleMonth } = getCycleForDate(
        schedules,
        new Date(),
      );

      const where = {
        creditCardId: card.id,
        ...(from && { cycleMonth: { gte: from } }),
      };
      const [bills, total] = await Promise.all([
        prisma.creditCardBill.findMany({
          where,
          orderBy: { cycleMonth: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.creditCardBill.count({ where }),
      ]);

      const amounts = await getBillAmounts(
        card.id,
        bills.map((bill) => cycleDateFilter(schedules, bill.cycleMonth)),
      );
      const items = bills.map((bill, i) =>
        serializeCreditCardBill(bill, amounts[i] ?? 0, currentCycleMonth),
      );

      return reply.status(200).send({ items, total, page, pageSize });
    },
  );
}

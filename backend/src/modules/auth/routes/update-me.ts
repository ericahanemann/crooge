import { verify } from "@node-rs/argon2";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { Prisma } from "../../../generated/prisma/client.ts";
import {
  errorResponseSchema,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  requiredText,
} from "../../../http/schemas/common.ts";
import { prisma } from "../../../lib/prisma.ts";
import { getPendingCounts } from "../pending-counts.ts";
import {
  colorThemeSchema,
  currencySchema,
  localeSchema,
  meResponseSchema,
  savingsRateSchema,
  themeSchema,
} from "../schemas.ts";
import { serializeMe } from "../serialize.ts";

const updateMeBodySchema = z
  .object({
    name: requiredText(MAX_NAME_LENGTH)
      .optional()
      .describe("Full display name."),
    email: z
      .email()
      .trim()
      .toLowerCase()
      .optional()
      .describe("Must be unique across all users."),
    currentPassword: z
      .string()
      .max(MAX_PASSWORD_LENGTH)
      .optional()
      .describe(
        "Required when `email` is present and the account has a password — changing the account's identity is gated behind reauth, same reasoning as `PATCH /me/password`. Not required for a Google-only account with no password set (nothing to reauth against); see `hasPassword` on `GET /me`.",
      ),
    locale: localeSchema.optional(),
    theme: themeSchema.optional(),
    colorTheme: colorThemeSchema.optional(),
    currency: currencySchema
      .optional()
      .describe(
        "Display-only: changes formatting, never converts stored amounts.",
      ),
    savingsRate: savingsRateSchema
      .optional()
      .describe(
        "Whole percent (0-100) of income treated as savings rather than budget. 0 (default) leaves today's behavior (budget == income) unchanged.",
      ),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "at least one field is required",
  })
  .describe(
    "Partial update to the authenticated user's own profile — every field is optional, but at least one is required.",
  );

/**
 * Updates the authenticated user's profile and/or account-scoped
 * preferences. Password changes have their own endpoint
 * (`PATCH /me/password`) — see its docstring for why they aren't folded in
 * here.
 */
export async function updateMe(app: FastifyInstance) {
  app.withTypeProvider<ZodTypeProvider>().patch(
    "/me",
    {
      onRequest: [app.authenticate],
      schema: {
        tags: ["auth"],
        summary: "Update the current user's profile",
        security: [{ bearerAuth: [] }],
        body: updateMeBodySchema,
        response: {
          200: meResponseSchema,
          401: errorResponseSchema.describe(
            "`email` was present but `currentPassword` didn't match.",
          ),
          404: errorResponseSchema,
          409: errorResponseSchema.describe(
            "A user with this email already exists, or `currency` can't change while there are unpaid shared expenses on either side (`open_shared_expenses`) or envelopes that follow the CDI (`cdi_envelopes`) or are shared (`shared_envelopes`).",
          ),
          422: errorResponseSchema.describe(
            "`email` was present, the account has a password, and `currentPassword` was missing. Whether this applies depends on `hasPassword` (`GET /me`), not just on the request body, so it can't be a static schema check.",
          ),
        },
      },
    },
    async (request, reply) => {
      const userId = request.user.sub;
      const { currentPassword, ...fields } = request.body;

      const existing = await prisma.user.findUnique({ where: { id: userId } });
      if (!existing) {
        return reply.status(404).send({ message: "user not found" });
      }

      // Whether `currentPassword` is required depends on `existing.password`
      // (DB state, not just this request's body), so this can't be a static
      // Zod refine the way `updateMeBodySchema`'s "at least one field"
      // check is — see the 422 response's description.
      if (fields.email && existing.password) {
        if (!currentPassword) {
          return reply.status(422).send({
            message: "currentPassword is required to change email",
          });
        }

        // The caller is already authenticated (the access token proves
        // identity), so there's no email-enumeration question here — just
        // "did you type your own password right." No dummy-hash timing
        // trick needed, unlike sign-in.
        const passwordMatches = await verify(
          existing.password,
          currentPassword,
        );
        if (!passwordMatches) {
          return reply.status(401).send({ message: "incorrect password" });
        }
      }
      // else: no password on the account (Google-only) — nothing to
      // reauth against; the access token alone is sufficient, same trust
      // level as any other field here.

      // Amounts are never converted, so changing currency would silently
      // change what an open share is worth. Declined ones don't count: the
      // person who declined them has no way to make them go away.
      if (fields.currency && fields.currency !== existing.currency) {
        const openShares = await prisma.sharedExpense.count({
          where: {
            OR: [{ ownerId: userId }, { friendId: userId }],
            status: "PENDING",
          },
        });
        if (openShares > 0) {
          return reply.status(409).send({
            message: "can't change currency with unpaid shared expenses",
            code: "open_shared_expenses",
          });
        }
      }

      // The CDI only makes sense in reais. An archived one doesn't count: it's
      // empty, and reopening it checks the currency again.
      if (fields.currency && fields.currency !== "BRL") {
        const cdiEnvelopes = await prisma.envelope.count({
          where: { userId, cdiPercent: { not: null }, archivedAt: null },
        });
        if (cdiEnvelopes > 0) {
          return reply.status(409).send({
            message: "can't change currency with envelopes that follow the CDI",
            code: "cdi_envelopes",
          });
        }
      }

      if (fields.currency && fields.currency !== existing.currency) {
        const sharedEnvelopes = await prisma.envelope.count({
          where: { userId, sharedEnvelopeId: { not: null } },
        });
        if (sharedEnvelopes > 0) {
          return reply.status(409).send({
            message: "can't change currency while sharing envelopes",
            code: "shared_envelopes",
          });
        }
      }

      try {
        const [user, pending] = await Promise.all([
          prisma.user.update({
            where: { id: userId },
            data: fields,
          }),
          getPendingCounts(userId),
        ]);

        return reply.status(200).send(serializeMe(user, pending));
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          return reply.status(409).send({ message: "e-mail already in use" });
        }

        throw error;
      }
    },
  );
}

import { z } from "zod";
import { MAX_PASSWORD_LENGTH } from "../../http/schemas/common.ts";

/**
 * Access/refresh token pair issued by `POST /sessions` and `POST
 * /sessions/refresh`. The refresh token is also set as an httpOnly cookie,
 * but is returned in the body too since some clients (e.g. a Next.js BFF
 * running server-side) need to persist it themselves rather than relying on
 * a browser cookie jar.
 */
export const sessionResponseSchema = z
  .object({
    accessToken: z
      .string()
      .describe(
        'Short-lived JWT (15 minutes). Send as an "Authorization: Bearer <token>" header on every authenticated request.',
      ),
    refreshToken: z
      .string()
      .describe(
        "Long-lived, single-use opaque token (30 days). Rotates on every refresh; reusing a stale one revokes the whole session family.",
      ),
  })
  .describe("Access/refresh token pair.");

z.globalRegistry.add(sessionResponseSchema, { id: "Session" });

/**
 * Shared by `POST /users`' `password` and `PATCH /me/password`'s
 * `newPassword` — one definition for the complexity rule so the two never
 * drift apart.
 */
export const passwordSchema = z
  .string()
  .min(8)
  .max(MAX_PASSWORD_LENGTH)
  .refine((value) => /\d/.test(value), {
    message: "must contain at least one number",
  })
  .refine((value) => /[^A-Za-z0-9]/.test(value), {
    message: "must contain at least one symbol",
  })
  .describe(
    "Minimum 8 characters, with at least one number and one symbol. Hashed with argon2 before storage.",
  );

// Allowed values for each account-scoped preference. Kept here (not as
// Prisma enums — see schema.prisma's comment on `User.locale` etc.) so
// growing the set (a new accent color, a new supported currency) is a
// one-line change here, not a migration.
export const localeSchema = z.enum(["en", "pt-BR"]);
export const themeSchema = z.enum(["light", "dark"]);
export const colorThemeSchema = z.enum([
  "pink",
  "violet",
  "emerald",
  "amber",
  "sky",
]);
// Display-only — see `currency` column comment in schema.prisma.
export const currencySchema = z.enum(["BRL", "USD", "EUR"]);
export const savingsRateSchema = z.int().min(0).max(100);

export type Locale = z.infer<typeof localeSchema>;
export type Theme = z.infer<typeof themeSchema>;
export type ColorTheme = z.infer<typeof colorThemeSchema>;
export type Currency = z.infer<typeof currencySchema>;

export const meResponseSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    email: z.email(),
    locale: localeSchema,
    theme: themeSchema,
    colorTheme: colorThemeSchema,
    currency: currencySchema,
    savingsRate: savingsRateSchema,
    avatarUrl: z
      .url()
      .nullable()
      .describe(
        "Google's own picture URL, set automatically the first time a Google sign-in/link resolves for this account and it doesn't already have one. There's no way to set this by hand — null for an account that's never signed in with Google, or whose Google account has no picture.",
      ),
    hasPassword: z
      .boolean()
      .describe(
        "False for a Google-only account that's never set one — `PATCH /me/password` doesn't require `currentPassword` in that case (see its own docs).",
      ),
    hasGoogleAccount: z
      .boolean()
      .describe(
        "Whether a Google account is linked (`POST /sessions/google` or `POST /me/google`).",
      ),
    pendingFriendRequests: z
      .int()
      .min(0)
      .describe("Number of incoming pending friend requests."),
    pendingEnvelopeInvites: z
      .number()
      .int()
      .describe("Invitations to shared envelopes waiting for an answer."),
    pendingSharedExpenses: z
      .int()
      .min(0)
      .describe(
        "Number of shared expenses waiting for the caller: shares they owe that are due, received ones whose expense they can still add, and their own that a friend declined (once per purchase).",
      ),
  })
  .describe("The authenticated user's profile.");

z.globalRegistry.add(meResponseSchema, { id: "Me" });

import type { User } from "../../generated/prisma/client.ts";
import type { PendingCounts } from "./pending-counts.ts";
import type { ColorTheme, Currency, Locale, Theme } from "./schemas.ts";

type MeSource = Pick<
  User,
  | "id"
  | "name"
  | "email"
  | "password"
  | "googleId"
  | "avatarUrl"
  | "locale"
  | "theme"
  | "colorTheme"
  | "currency"
  | "savingsRate"
>;

/**
 * `locale`/`theme`/`colorTheme`/`currency` are plain DB columns (not
 * Postgres enums — see schema.prisma), validated against their Zod enums
 * only at write time (`PATCH /me`) — trusted here, not re-checked. Same
 * pattern as `categories/serialize.ts`'s `icon` cast.
 */
export function serializeMe(user: MeSource, pending: PendingCounts) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    locale: user.locale as Locale,
    theme: user.theme as Theme,
    colorTheme: user.colorTheme as ColorTheme,
    currency: user.currency as Currency,
    savingsRate: user.savingsRate,
    avatarUrl: user.avatarUrl,
    // Never serialize `password`/`googleId` themselves — only derived
    // booleans.
    hasPassword: user.password !== null,
    hasGoogleAccount: user.googleId !== null,
    pendingFriendRequests: pending.pendingFriendRequests,
    pendingSharedExpenses: pending.pendingSharedExpenses,
    pendingEnvelopeInvites: pending.pendingEnvelopeInvites,
  };
}

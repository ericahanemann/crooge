import { z } from "zod";

export const friendshipStatusSchema = z.enum(["pending", "accepted"]);

export const STATUS_TO_DB = {
  pending: "PENDING",
  accepted: "ACCEPTED",
} as const;

export const STATUS_TO_API = {
  PENDING: "pending",
  ACCEPTED: "accepted",
} as const;

export const friendshipDirectionSchema = z.enum(["sent", "received"]);

const friendshipUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email(),
  avatarUrl: z.url().nullable(),
});

export const friendshipResponseSchema = z
  .object({
    id: z.uuid(),
    status: friendshipStatusSchema,
    direction: friendshipDirectionSchema.describe(
      '"sent" when the authenticated user is the requester, "received" when they are the addressee.',
    ),
    user: friendshipUserSchema.describe(
      "The other party in the friendship (not the authenticated user).",
    ),
    sameCurrency: z
      .boolean()
      .describe(
        "Whether both people use the same currency. Expenses and envelopes can only be shared when they do. Says so without revealing which currency the other person uses.",
      ),
    sharedEnvelopes: z
      .array(z.string())
      .describe(
        "Names of the envelopes the two save in together. They go on if the friendship ends, so the UI says so before removing a friend. Only filled in by `GET /friendships`.",
      ),
    createdAt: z.string().describe("ISO-8601 timestamp."),
  })
  .describe("A friendship or pending friend request.");

z.globalRegistry.add(friendshipResponseSchema, { id: "Friendship" });

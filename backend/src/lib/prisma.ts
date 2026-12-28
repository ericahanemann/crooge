import net from "node:net";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "../env/index.ts";
import { PrismaClient } from "../generated/prisma/client.ts";

// When a host has several addresses (IPv4 and IPv6, usually), Node tries them
// one by one and gives each only 250ms by default. The production database is
// a round trip away from a small server that opens several connections at
// once, so a perfectly good connection could miss that. Node then moved on to
// the next address, unreachable from there, and the query failed with a
// `PrismaClientKnownRequestError` that gives no reason at all.
net.setDefaultAutoSelectFamilyAttemptTimeout(2_000);

// Shared across the whole process (Prisma manages its own connection pool
// internally) — routes import this instead of constructing their own client.
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

export const prisma = new PrismaClient({
  adapter,
  log: env.NODE_ENV === "dev" ? ["query"] : [],
});

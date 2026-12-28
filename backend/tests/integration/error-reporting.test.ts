import type { ErrorEvent } from "@sentry/node";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Prisma } from "../../src/generated/prisma/client.ts";

// The real Sentry, unlike `error-handler.test.ts`: this is about what it
// ends up sending. Nothing leaves the process, see `beforeSend` below.
vi.stubEnv("SENTRY_DSN", "http://key@localhost:1/1");
const { app } = await import("../../src/app.ts");
const { Sentry } = await import("../../src/lib/sentry.ts");

const events: ErrorEvent[] = [];

app.get("/api/v1/__test/unreachable-database", async () => {
  throw new Prisma.PrismaClientKnownRequestError("", {
    code: "ETIMEDOUT",
    clientVersion: "test",
  });
});

beforeAll(async () => {
  const client = Sentry.getClient();
  if (!client) throw new Error("Sentry isn't on");
  client.getOptions().beforeSend = (event) => {
    events.push(event);
    return null;
  };
  await app.ready();
});

afterAll(async () => {
  await app.close();
  await Sentry.close();
  vi.unstubAllEnvs();
});

// Sentry's own Fastify integration used to report the error first, bare, so
// the handler's report was dropped as a duplicate and production errors
// arrived without the Prisma code that says what went wrong.
it("reports an unexpected error once, with its Prisma code and route", async () => {
  const response = await app.inject({
    method: "GET",
    url: "/api/v1/__test/unreachable-database",
  });

  expect(response.statusCode).toBe(500);
  expect(events).toHaveLength(1);
  expect(events[0]?.tags).toMatchObject({
    prismaCode: "ETIMEDOUT",
    route: "GET /api/v1/__test/unreachable-database",
    requestId: response.json().requestId,
  });
});

import { randomUUID } from "node:crypto";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import fastify, { type FastifyError, type FastifyRequest } from "fastify";
import {
  hasZodFastifySchemaValidationErrors,
  isResponseSerializationError,
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import { env } from "./env/index.ts";
import { Prisma } from "./generated/prisma/client.ts";
import { API_V1_PREFIX } from "./http/api-prefix.ts";
import { authenticate } from "./http/hooks/authenticate.ts";
import { RuleError } from "./http/rule-error.ts";
import { Sentry } from "./lib/sentry.ts";
import { resolveTrustProxy } from "./lib/trust-proxy.ts";
import { authenticateSession } from "./modules/auth/routes/authenticate-session.ts";
import { deleteMe } from "./modules/auth/routes/delete-me.ts";
import { getMe } from "./modules/auth/routes/get-me.ts";
import { googleSignIn } from "./modules/auth/routes/google-sign-in.ts";
import { linkGoogle } from "./modules/auth/routes/link-google.ts";
import { logout } from "./modules/auth/routes/logout.ts";
import { refreshSession } from "./modules/auth/routes/refresh-session.ts";
import { registerUser } from "./modules/auth/routes/register-user.ts";
import { updateMe } from "./modules/auth/routes/update-me.ts";
import { updatePassword } from "./modules/auth/routes/update-password.ts";
import { createCategory } from "./modules/categories/routes/create-category.ts";
import { deleteCategory } from "./modules/categories/routes/delete-category.ts";
import { listCategories } from "./modules/categories/routes/list-categories.ts";
import { updateCategory } from "./modules/categories/routes/update-category.ts";
import { createCreditCard } from "./modules/credit-cards/routes/create-credit-card.ts";
import { deleteCreditCard } from "./modules/credit-cards/routes/delete-credit-card.ts";
import { getCreditCard } from "./modules/credit-cards/routes/get-credit-card.ts";
import { listCreditCardBills } from "./modules/credit-cards/routes/list-credit-card-bills.ts";
import { listCreditCardDueBills } from "./modules/credit-cards/routes/list-credit-card-due-bills.ts";
import { listCreditCardTransactions } from "./modules/credit-cards/routes/list-credit-card-transactions.ts";
import { listCreditCards } from "./modules/credit-cards/routes/list-credit-cards.ts";
import { payCreditCardBill } from "./modules/credit-cards/routes/pay-credit-card-bill.ts";
import { updateCreditCard } from "./modules/credit-cards/routes/update-credit-card.ts";
import { getCommitments } from "./modules/dashboard/routes/get-commitments.ts";
import { getInsights } from "./modules/dashboard/routes/get-insights.ts";
import { acceptEnvelopeInvite } from "./modules/envelopes/routes/accept-envelope-invite.ts";
import { createEnvelope } from "./modules/envelopes/routes/create-envelope.ts";
import { createEnvelopeEntry } from "./modules/envelopes/routes/create-envelope-entry.ts";
import { deleteEnvelope } from "./modules/envelopes/routes/delete-envelope.ts";
import { deleteEnvelopeEntry } from "./modules/envelopes/routes/delete-envelope-entry.ts";
import { deleteEnvelopeInvite } from "./modules/envelopes/routes/delete-envelope-invite.ts";
import { getEnvelope } from "./modules/envelopes/routes/get-envelope.ts";
import { inviteToEnvelope } from "./modules/envelopes/routes/invite-to-envelope.ts";
import { listEnvelopeInvites } from "./modules/envelopes/routes/list-envelope-invites.ts";
import { listEnvelopes } from "./modules/envelopes/routes/list-envelopes.ts";
import { removeEnvelopeMember } from "./modules/envelopes/routes/remove-envelope-member.ts";
import { setEnvelopeValue } from "./modules/envelopes/routes/set-envelope-value.ts";
import { updateEnvelope } from "./modules/envelopes/routes/update-envelope.ts";
import { updateEnvelopeEntry } from "./modules/envelopes/routes/update-envelope-entry.ts";
import { acceptFriendship } from "./modules/friendships/routes/accept-friendship.ts";
import { createFriendship } from "./modules/friendships/routes/create-friendship.ts";
import { deleteFriendship } from "./modules/friendships/routes/delete-friendship.ts";
import { listFriendships } from "./modules/friendships/routes/list-friendships.ts";
import { addMatchingExpense } from "./modules/shared-expenses/routes/add-matching-expense.ts";
import { declineSharedExpense } from "./modules/shared-expenses/routes/decline-shared-expense.ts";
import { deleteSharedExpense } from "./modules/shared-expenses/routes/delete-shared-expense.ts";
import { dismissMatchingExpense } from "./modules/shared-expenses/routes/dismiss-matching-expense.ts";
import { getSharedExpenses } from "./modules/shared-expenses/routes/get-shared-expenses.ts";
import { paySharedExpense } from "./modules/shared-expenses/routes/pay-shared-expense.ts";
import { receiveSharedExpense } from "./modules/shared-expenses/routes/receive-shared-expense.ts";
import { removeMatchingExpense } from "./modules/shared-expenses/routes/remove-matching-expense.ts";
import { undoSharedExpensePayment } from "./modules/shared-expenses/routes/undo-shared-expense-payment.ts";
import { updateSharedExpense } from "./modules/shared-expenses/routes/update-shared-expense.ts";
import { createTransaction } from "./modules/transactions/routes/create-transaction.ts";
import { deleteTransaction } from "./modules/transactions/routes/delete-transaction.ts";
import { getTransactionsSummary } from "./modules/transactions/routes/get-transactions-summary.ts";
import { listTransactions } from "./modules/transactions/routes/list-transactions.ts";
import { updateTransaction } from "./modules/transactions/routes/update-transaction.ts";

// Request logging is otherwise off (default) to keep local `npm test` output
// clean — but in CI, a hung/failed request has no other way to be observed
// (no attaching a debugger to the runner), so trade the noise for visibility.
// `redact` keeps plaintext passwords (signup, sign-in, profile/password
// updates) out of those CI logs rather than serializing the raw body.
export const app = fastify({
  logger: process.env.CI
    ? {
        redact: [
          "req.body.password",
          "req.body.currentPassword",
          "req.body.newPassword",
        ],
      }
    : false,
  trustProxy: resolveTrustProxy(env.TRUST_PROXY),
  // Fastify's default id is a per-process counter (`req-1`, `req-2`, ...) —
  // fine for in-process log correlation, but it resets on every restart and
  // isn't unique across instances, so it can't double as the id we hand back
  // to a client and tag a Sentry event with (see the error handler below).
  genReqId: () => randomUUID(),
});

// Unauthenticated, no rate limit — this is what a host's own health check
// polls (sometimes every few seconds) to decide whether to keep routing
// traffic here, restart the instance, or mark a deploy as failed. Liveness
// only (process is up and answering), not readiness (e.g. a DB ping) —
// a transient DB hiccup shouldn't make a host kill an otherwise-fine
// instance.
app.get("/health", { config: { rateLimit: false } }, async () => ({
  status: "ok",
}));

app.register(cors, { origin: env.FRONTEND_URL, credentials: true });
app.register(cookie);
app.register(jwt, { secret: env.JWT_SECRET });

// Skipped under the test runner: the integration suite fires far more
// requests at `/sessions`/`/users` etc. in a few seconds than any real
// client would in the same window (that's the point of an integration
// suite), and this plugin's exact thresholds aren't product behavior worth
// asserting there the way `lockout.ts`'s account-lockout logic is (see
// `tests/unit/rate-limit.test.ts` for that, exercised against a standalone
// instance using these same exported configs). Global default here is
// deliberately loose — a basic anti-abuse net; `AUTH_*_RATE_LIMIT` configs
// (see `http/rate-limit.ts`) tighten it on the specific routes that check a
// password or mint a session.
if (env.NODE_ENV !== "test") {
  app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: "1 minute",
    errorResponseBuilder: () => ({
      message: "too many requests — try again later",
    }),
  });
}

app.decorate("authenticate", authenticate);

// Every route's `schema.body`/`querystring`/`params`/`response` is a zod
// object: these two compilers make Fastify validate requests and serialize
// responses straight from those schemas (no more manual `.parse()` calls in
// handlers), and `jsonSchemaTransform` below feeds the same schemas to
// @fastify/swagger to generate the OpenAPI document — one definition, used
// for validation, serialization, and docs.
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

app.register(swagger, {
  openapi: {
    openapi: "3.1.0",
    info: {
      title: "Crooge API",
      description:
        "Backend for Crooge, a personal finance tracker (monthly income/expenses + credit card bills). " +
        "Every route below is served under `/api/v1`. Every endpoint below `/api/v1/me` and " +
        "`/api/v1/sessions*` requires a bearer access token, obtained from `POST /api/v1/sessions` and " +
        "renewed via `POST /api/v1/sessions/refresh`. " +
        "Requests that fail body/query/param validation return `400` with `{ message, issues }`, where " +
        "`issues` maps each invalid field path to its error messages; malformed requests Fastify rejects " +
        "before validation (e.g. an empty body with a `Content-Type: application/json` header) return their " +
        "own 4xx with `{ message }`. Neither shape is repeated on every endpoint below since both are the " +
        "same everywhere.",
      version: "0.1.0",
    },
    servers: [{ url: `http://localhost:${env.PORT}`, description: "Local" }],
    tags: [
      {
        name: "auth",
        description: "Registration, sign-in, session refresh/logout.",
      },
      {
        name: "transactions",
        description: "Income/expense transactions and the monthly summary.",
      },
      {
        name: "credit-cards",
        description: "Credit cards and their billing cycles.",
      },
      {
        name: "dashboard",
        description:
          "What can only be seen across months, or by combining the other resources.",
      },
      {
        name: "categories",
        description:
          "User-defined custom categories, on top of the built-in ones.",
      },
      {
        name: "friendships",
        description: "Friend requests and accepted friendships.",
      },
      {
        name: "shared-expenses",
        description:
          "What friends owe each other for shared expenses, and paying it. Shares are created along with the expense, in `transactions`.",
      },
      {
        name: "envelopes",
        description:
          "Money put away. Deposits and withdrawals also show up in the month, as read-only `transactions`.",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description:
            'Access token from `POST /api/v1/sessions` — send as "Authorization: Bearer <token>".',
        },
      },
    },
  },
  transform: jsonSchemaTransform,
  transformObject: jsonSchemaTransformObject,
});

app.register(swaggerUi, { routePrefix: "/docs" });

app.register(
  async (api) => {
    api.register(registerUser);
    api.register(authenticateSession);
    api.register(googleSignIn);
    api.register(linkGoogle);
    api.register(refreshSession);
    api.register(logout);
    api.register(getMe);
    api.register(updateMe);
    api.register(updatePassword);
    api.register(deleteMe);
    api.register(createTransaction);
    api.register(listTransactions);
    api.register(getTransactionsSummary);
    api.register(updateTransaction);
    api.register(deleteTransaction);
    api.register(createCreditCard);
    api.register(updateCreditCard);
    api.register(deleteCreditCard);
    api.register(listCreditCards);
    api.register(listCreditCardDueBills);
    api.register(getCreditCard);
    api.register(listCreditCardBills);
    api.register(listCreditCardTransactions);
    api.register(payCreditCardBill);
    api.register(getCommitments);
    api.register(getInsights);
    api.register(listCategories);
    api.register(createCategory);
    api.register(updateCategory);
    api.register(deleteCategory);
    api.register(listFriendships);
    api.register(createFriendship);
    api.register(acceptFriendship);
    api.register(deleteFriendship);
    api.register(getSharedExpenses);
    api.register(updateSharedExpense);
    api.register(deleteSharedExpense);
    api.register(paySharedExpense);
    api.register(receiveSharedExpense);
    api.register(undoSharedExpensePayment);
    api.register(declineSharedExpense);
    api.register(addMatchingExpense);
    api.register(removeMatchingExpense);
    api.register(dismissMatchingExpense);
    api.register(listEnvelopes);
    api.register(getEnvelope);
    api.register(createEnvelope);
    api.register(updateEnvelope);
    api.register(deleteEnvelope);
    api.register(createEnvelopeEntry);
    api.register(updateEnvelopeEntry);
    api.register(deleteEnvelopeEntry);
    api.register(setEnvelopeValue);
    api.register(inviteToEnvelope);
    api.register(removeEnvelopeMember);
    api.register(listEnvelopeInvites);
    api.register(acceptEnvelopeInvite);
    api.register(deleteEnvelopeInvite);
  },
  { prefix: API_V1_PREFIX },
);

// Only the two `captureReportableError` call sites below are truly
// unexpected (a bug, not a known/handled failure mode) — validation errors
// and routes' own `reply.status(4xx).send(...)` returns never reach this
// handler at all, and the "known 4xx thrown by Fastify itself" branch just
// below is still something a client caused on purpose (bad JSON, payload
// too large, ...). Reporting only these two keeps Sentry's inbox to actual
// bugs instead of routine client mistakes.
// `captureException` only queues the event — actual delivery happens on a
// background timer. In a long-running server that's normally fine (the
// process keeps running and the queue drains on its own), but it gives no
// guarantee the event is actually on the wire before this function returns.
// Awaiting `flush` here forces that queue to drain (or time out) before the
// response goes out, trading a little latency on the 500 path for certainty
// the event was actually sent.
async function captureReportableError(
  error: FastifyError,
  request: FastifyRequest,
) {
  app.log.error(error);
  Sentry.captureException(error, {
    contexts: {
      request: {
        method: request.method,
        url: request.url,
        route: request.routeOptions.url,
      },
    },
    // Tags (unlike contexts) are searchable/filterable in Sentry — e.g.
    // `prismaCode:P2028` finds every interactive-transaction timeout.
    tags: {
      requestId: request.id,
      route: `${request.method} ${request.routeOptions.url ?? request.url}`,
      ...(error instanceof Prisma.PrismaClientKnownRequestError
        ? { prismaCode: error.code }
        : {}),
    },
    user: request.user ? { id: request.user.sub } : undefined,
  });
  await Sentry.flush(2000);
}

app.setErrorHandler<FastifyError>(async (error, request, reply) => {
  if (hasZodFastifySchemaValidationErrors(error)) {
    const issues: Record<string, string[]> = {};
    for (const issue of error.validation) {
      const path =
        issue.instancePath.replace(/^\//, "").replaceAll("/", ".") || "body";
      if (!issues[path]) issues[path] = [];
      issues[path].push(issue.message ?? "invalid");
    }

    return reply.status(400).send({ message: "validation error", issues });
  }

  if (isResponseSerializationError(error)) {
    // A route's handler returned data that doesn't match its own declared
    // response schema — a bug in the route, not a client error.
    await captureReportableError(error, request);
    return reply
      .status(500)
      .send({ message: "internal server error", requestId: request.id });
  }

  // A business rule (shared expenses, envelopes), thrown from inside a
  // database transaction so that it rolls back. The one exception to routes
  // sending their own 4xx: every one of theirs can fail this way.
  if (error instanceof RuleError) {
    return reply
      .status(error.statusCode)
      .send({ message: error.message, code: error.code });
  }

  // Fastify's own request-parsing errors (malformed/empty JSON body,
  // payload too large, unsupported content-type, ...) carry a real 4xx
  // `statusCode` and a client-safe `message` — surface those as-is instead
  // of masking them as a 500.
  if (error.statusCode !== undefined && error.statusCode < 500) {
    return reply.status(error.statusCode).send({ message: error.message });
  }

  await captureReportableError(error, request);

  return reply
    .status(500)
    .send({ message: "internal server error", requestId: request.id });
});

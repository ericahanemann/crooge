/** 503 is for something we depend on being down, when going on would record a wrong amount. */
type RuleStatus = 404 | 409 | 422 | 503;

/**
 * A business rule was broken. Thrown rather than returned because the checks
 * run inside a database transaction that has to roll back. Routes let it
 * through: the error handler in `app.ts` replies with `statusCode` and
 * `{ message, code }`. Each module that needs it has its own subclass, next
 * to the list of rules it can break.
 */
export class RuleError extends Error {
  readonly statusCode: RuleStatus;
  readonly code?: string;

  constructor(statusCode: RuleStatus, message: string, code?: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * A failed backend call: the HTTP status plus the backend's
 * `{ message, issues, code }` error body. Thrown by the server-side API wrappers (`features/auth/api.ts`)
 * and rebuilt client-side by `AuthProvider` from an action's error result,
 * which is why it lives in shared code: client components check
 * `err instanceof ApiError && err.status === 409` to pick a message.
 */
export class ApiError extends Error {
  status: number;
  issues?: Record<string, string[] | undefined>;
  code?: string;

  constructor(
    status: number,
    message: string,
    issues?: Record<string, string[] | undefined>,
    code?: string,
  ) {
    super(message);
    this.status = status;
    this.issues = issues;
    this.code = code;
  }
}

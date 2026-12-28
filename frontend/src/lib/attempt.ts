/**
 * Awaits a server action, giving `fallback` if the call itself fails (no
 * connection, a deploy in between). Actions return their expected failures,
 * so this is only for the unexpected ones: inside a transition, a rejection
 * would replace the whole page with its error screen, and lose whatever the
 * user had typed. An expired session also rejects, but the router takes the
 * user to sign in regardless.
 */
export async function attempt<T>(action: Promise<T>, fallback: T): Promise<T> {
  try {
    return await action;
  } catch {
    return fallback;
  }
}

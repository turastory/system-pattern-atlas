/**
 * A fallback with the matching rules of Resilience4j's Spring `fallbackMethod`:
 * - every error from the call goes to the fallback handlers, like a catch block;
 * - the handler for the closest error class wins (the error's own class, then its parents);
 * - with no matching handler, the original error is thrown again.
 * The fallback runs whatever state a circuit breaker around the call is in, so a rejection
 * from an open breaker gets the same treatment as a timeout.
 *
 * Keep fallbacks local: a fixed value, a cached copy, an empty result. A fallback that calls
 * another service only runs during failures, so its load and its bugs show up then.
 */

// The constructor of an error class. Handlers are keyed by class, as fallback methods are by
// their exception parameter.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ErrorClass = abstract new (...args: any[]) => Error;

export interface FallbackHandler<T> {
  readonly on: ErrorClass;
  readonly recover: (error: Error) => T;
}

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`no response within ${ms} ms`);
    this.name = "TimeoutError";
  }
}

/** The handler for the closest class of `error`, or undefined when none matches. */
export function findHandler<T>(
  error: unknown,
  handlers: readonly FallbackHandler<T>[],
): FallbackHandler<T> | undefined {
  if (!(error instanceof Error)) return undefined;
  for (
    let proto: object | null = Object.getPrototypeOf(error);
    proto && proto !== Object.prototype;
    proto = Object.getPrototypeOf(proto)
  ) {
    const handler = handlers.find((item) => item.on.prototype === proto);
    if (handler) return handler;
  }
  return undefined;
}

/** Runs `call`; on an error with a matching handler, returns that handler's value instead. */
export async function withFallback<T>(
  call: () => Promise<T>,
  handlers: readonly FallbackHandler<T>[],
): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const handler = findHandler(error, handlers);
    if (!handler) throw error;
    return handler.recover(error as Error);
  }
}

/** Rejects with TimeoutError when `call` takes longer than `ms`, and aborts it. */
export async function withTimeout<T>(
  call: (signal: AbortSignal) => Promise<T>,
  ms: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(ms));
    }, ms);
  });
  try {
    return await Promise.race([call(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

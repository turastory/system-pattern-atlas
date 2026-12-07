/*
 * Decorators around one function type, Send. Each decorator takes the next Send and returns a
 * Send with the same signature, adding one responsibility before or after forwarding, so they
 * stack in any order and any number. The first middleware given to chain() is the outermost.
 */

export interface HttpRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly signal?: AbortSignal;
}

export interface HttpResponse {
  readonly status: number;
  readonly body: string;
}

export type Send = (request: HttpRequest) => Promise<HttpResponse>;
export type Middleware = (next: Send) => Send;

/** Wraps base in middlewares; the first one sees the request first and the response last. */
export function chain(base: Send, ...middlewares: readonly Middleware[]): Send {
  return middlewares.reduceRight<Send>((next, middleware) => middleware(next), base);
}

/** Writes the method, URL and headers of every request it forwards. */
export const logging =
  (write: (line: string) => void): Middleware =>
  (next) =>
  (request) => {
    write(`${request.method} ${request.url} ${JSON.stringify(request.headers)}`);
    return next(request);
  };

/** Adds a bearer token on a copy of the request; the caller's object is left alone. */
export const auth =
  (token: string): Middleware =>
  (next) =>
  (request) =>
    next({ ...request, headers: { ...request.headers, authorization: `Bearer ${token}` } });

/** Repeats a request that threw or got a 5xx, up to `attempts` in all, while not aborted. */
export const retry =
  (attempts: number): Middleware =>
  (next) =>
  async (request) => {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await next(request);
        if (response.status < 500 || attempt >= attempts) return response;
      } catch (error) {
        if (attempt >= attempts || request.signal?.aborted) throw error;
      }
      if (request.signal?.aborted) throw request.signal.reason;
    }
  };

/** Aborts each request that passes through this layer after `ms`. */
export const timeout =
  (ms: number): Middleware =>
  (next) =>
  async (request) => {
    const controller = new AbortController();
    const abort = () => controller.abort(request.signal?.reason ?? new Error(`timeout ${ms}ms`));
    const timer = setTimeout(abort, ms);
    request.signal?.addEventListener("abort", abort, { once: true });
    try {
      return await next({ ...request, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", abort);
    }
  };

/** Counts the requests that reach this layer. */
export const metrics =
  (counter: { requests: number }): Middleware =>
  (next) =>
  (request) => {
    counter.requests += 1;
    return next(request);
  };

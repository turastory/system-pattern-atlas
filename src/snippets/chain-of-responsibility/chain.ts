/**
 * A chain of request handlers in the shape of Express middleware: each handler answers the
 * request or calls next() to pass it on. The sender calls the chain and never learns which
 * handler answered. A request that every handler passes on falls off the end unanswered, so
 * the result says so instead of hiding it. The page's scenes run this code.
 */

export interface ChainRequest {
  readonly path: string;
  readonly token?: string;
  /** Client IP, the rate-limit key. */
  readonly ip: string;
}

export interface Reply {
  readonly status: number;
  readonly body: string;
}

export type Handler = (request: ChainRequest, next: () => Reply | undefined) => Reply | undefined;

export interface Named {
  readonly name: string;
  readonly handle: Handler;
}

export interface Outcome {
  /** undefined when the request fell off the end of the chain. */
  readonly reply: Reply | undefined;
  /** Names of the handlers that ran, in order; the last one answered unless reply is undefined. */
  readonly ran: readonly string[];
}

/** Links the handlers in order and runs one request through them. */
export function runChain(handlers: readonly Named[], request: ChainRequest): Outcome {
  const ran: string[] = [];
  const at = (index: number): Reply | undefined => {
    const handler = handlers[index];
    if (!handler) return undefined;
    ran.push(handler.name);
    return handler.handle(request, () => at(index + 1));
  };
  return { reply: at(0), ran };
}

/** Answers 401 unless the request carries the valid token. */
export function auth(validToken: string): Named {
  return {
    name: "auth",
    handle: (request, next) =>
      request.token === validToken ? next() : { status: 401, body: "unauthorized" },
  };
}

/** Counts every request it sees against its IP and answers 429 past `limit` (one window). */
export function rateLimit(limit: number): Named & { readonly counted: Map<string, number> } {
  const counted = new Map<string, number>();
  return {
    name: "limit",
    counted,
    handle: (request, next) => {
      const used = (counted.get(request.ip) ?? 0) + 1;
      counted.set(request.ip, used);
      return used <= limit ? next() : { status: 429, body: "too many requests" };
    },
  };
}

/** Answers the paths it knows and passes the rest on. */
export function routes(paths: readonly string[]): Named {
  return {
    name: "routes",
    handle: (request, next) =>
      paths.includes(request.path) ? { status: 200, body: request.path.slice(1) } : next(),
  };
}

/** Ends the chain: whatever reaches it gets a 404. */
export const notFound: Named = {
  name: "notFound",
  handle: () => ({ status: 404, body: "not found" }),
};

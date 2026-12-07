/**
 * The decisions an API gateway makes for each request, in the order of the page's gateway.yaml:
 * check the token, take a token from the user's bucket, pick a service by path. The page's
 * scenes run this code.
 */

export interface Route {
  /** Path prefix, as in Envoy's `match: { prefix }`. */
  readonly prefix: string;
  readonly service: string;
}

/** The longest matching prefix wins (Envoy instead takes the first match in file order). */
export function routeOf(routes: readonly Route[], path: string): Route | undefined {
  return routes
    .filter((route) => path.startsWith(route.prefix))
    .toSorted((a, b) => b.prefix.length - a.prefix.length)[0];
}

/** Envoy's token bucket: starts full, adds `tokensPerFill` every `fillIntervalMs`. */
export interface BucketConfig {
  readonly maxTokens: number;
  readonly tokensPerFill: number;
  readonly fillIntervalMs: number;
}

export class TokenBucket {
  private tokens: number;
  private filledAt = 0;

  constructor(private readonly config: BucketConfig) {
    this.tokens = config.maxTokens;
  }

  take(nowMs: number): boolean {
    const fills = Math.floor((nowMs - this.filledAt) / this.config.fillIntervalMs);
    if (fills > 0) {
      this.tokens = Math.min(
        this.config.maxTokens,
        this.tokens + fills * this.config.tokensPerFill,
      );
      this.filledAt += fills * this.config.fillIntervalMs;
    }
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** What the gateway learns from the Authorization header. */
export type Token =
  | { readonly kind: "valid"; readonly sub: string }
  | { readonly kind: "missing" }
  | { readonly kind: "invalid" };

export interface GatewayRequest {
  readonly path: string;
  readonly token: Token;
  readonly atMs: number;
}

export type Decision =
  | { readonly status: 200; readonly service: string; readonly userId: string }
  | { readonly status: 401 | 404 | 429; readonly service?: undefined };

export interface GatewayConfig {
  readonly routes: readonly Route[];
  /** One bucket per verified user (the descriptor on x-user-id); omit for no limit. */
  readonly perUser?: BucketConfig;
}

export class Gateway {
  private readonly buckets = new Map<string, TokenBucket>();

  constructor(private readonly config: GatewayConfig) {}

  handle(request: GatewayRequest): Decision {
    // jwt_authn: no valid token, no request at any service.
    if (request.token.kind !== "valid") return { status: 401 };
    const userId = request.token.sub;
    const limit = this.config.perUser;
    if (limit) {
      let bucket = this.buckets.get(userId);
      if (!bucket) {
        bucket = new TokenBucket(limit);
        this.buckets.set(userId, bucket);
      }
      if (!bucket.take(request.atMs)) return { status: 429 };
    }
    const route = routeOf(this.config.routes, request.path);
    if (!route) return { status: 404 };
    // The service gets the verified subject as x-user-id, never the client's own header.
    return { status: 200, service: route.service, userId };
  }
}

/**
 * Time for one screen that needs `calls` answers, when every client round trip costs `rttMs`
 * and the gateway's call to a service `internalMs`. Sequential calls wait for each other;
 * parallel calls overlap but still send `calls` requests; an aggregated call sends one.
 */
export function screenTimeMs(
  mode: "sequential" | "parallel" | "aggregated",
  calls: number,
  rttMs: number,
  internalMs: number,
): { readonly ms: number; readonly clientRequests: number } {
  switch (mode) {
    case "sequential":
      return { ms: calls * (rttMs + internalMs), clientRequests: calls };
    case "parallel":
      return { ms: rttMs + internalMs, clientRequests: calls };
    case "aggregated":
      return { ms: rttMs + internalMs, clientRequests: 1 };
  }
}

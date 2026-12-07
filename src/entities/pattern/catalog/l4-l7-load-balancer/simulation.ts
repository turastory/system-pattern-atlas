import { L4Balancer, L7Balancer } from "@/snippets/l4-l7-load-balancer/balancer";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: four clients, each on one long-lived connection, send requests to backends a, b, c.
 * - Event: the same traffic goes once through an L4 balancer and once through an L7 balancer.
 * - Notice: under L4 one backend holds two connections and takes half the requests; under L7
 *   the three request bars grow evenly.
 */

/**
 * L4 and L7 balancing of one fixed stream of requests, with the TypeScript example's balancers.
 * Model rules:
 * - `clients` clients each send `requestsPerClient` requests, one every `gapMs`, client i
 *   starting at i * gapMs / clients so their requests interleave.
 * - L4 (`mode` "l4") picks a backend by round robin when a connection opens. With `keepAlive`
 *   each client opens one connection at its first request; without it every request opens one.
 * - L7 picks a backend by round robin for every request.
 * - `failing` names a backend that answers 503. At L7, `retry` sends a 5xx again to a backend the
 *   request has not tried, up to num_retries more times.
 * Numbers this model produces are about the model, not about any real system.
 */

export const BACKENDS = ["a", "b", "c"] as const;
export type Backend = (typeof BACKENDS)[number];

export interface SimulationParams {
  readonly mode: "l4" | "l7";
  readonly keepAlive: boolean;
  readonly clients: number;
  readonly requestsPerClient: number;
  readonly gapMs: number;
  readonly failing: Backend | null;
  /** Envoy num_retries on 5xx; 0 means no retry. */
  readonly numRetries: number;
}

export interface SimRequest {
  readonly id: number;
  readonly client: number;
  readonly at: number;
  /** Backends tried in order; the last one answered. */
  readonly tried: readonly Backend[];
  readonly status: number;
}

export interface Run {
  readonly params: SimulationParams;
  readonly requests: readonly SimRequest[];
  /** With keep-alive at L4, the backend each client's connection is pinned to. */
  readonly pinned: readonly (Backend | null)[];
  readonly endMs: number;
}

export function simulate(params: SimulationParams): Run {
  const order = Array.from({ length: params.clients * params.requestsPerClient }, (_, n) => {
    const client = n % params.clients;
    const k = Math.floor(n / params.clients);
    return { client, at: Math.round(k * params.gapMs + (client * params.gapMs) / params.clients) };
  }).sort((x, y) => x.at - y.at || x.client - y.client);
  const answer = (backend: Backend) => (backend === params.failing ? 503 : 200);
  const l4 = new L4Balancer<Backend>(BACKENDS);
  const l7 = new L7Balancer<Backend>(BACKENDS);
  const pinned: (Backend | null)[] = Array.from({ length: params.clients }, () => null);
  const requests = order.map(({ client, at }, id): SimRequest => {
    if (params.mode === "l7") {
      const { tried, status } = l7.route(answer, {
        numRetries: params.numRetries,
        skipTried: true,
      });
      return { id, client, at, tried, status };
    }
    let backend: Backend;
    if (params.keepAlive) {
      backend = pinned[client] ?? l4.open().backend;
      pinned[client] = backend;
    } else {
      backend = l4.open().backend;
    }
    return { id, client, at, tried: [backend], status: answer(backend) };
  });
  const last = requests.at(-1)?.at ?? 0;
  return { params, requests, pinned, endMs: last + params.gapMs };
}

/** The backend that answered a request. */
export const answeredBy = (request: SimRequest): Backend => request.tried.at(-1) ?? BACKENDS[0];

/** Requests each backend answered by `ms` (all of them by default). */
export function countsAt(run: Run, ms = Infinity): Record<Backend, number> {
  const counts: Record<Backend, number> = { a: 0, b: 0, c: 0 };
  for (const request of run.requests) if (request.at <= ms) counts[answeredBy(request)] += 1;
  return counts;
}

/** Requests that ended in a 5xx by `ms`. */
export const failedAt = (run: Run, ms = Infinity): number =>
  run.requests.filter((request) => request.at <= ms && request.status >= 500).length;

/** Largest share of requests one backend answered. */
export function topShare(run: Run): number {
  const counts = Object.values(countsAt(run));
  return Math.max(...counts) / Math.max(1, run.requests.length);
}

export const BASE_PARAMS: SimulationParams = {
  mode: "l4",
  keepAlive: true,
  clients: 4,
  requestsPerClient: 12,
  gapMs: 400,
  failing: null,
  numRetries: 0,
};

export const THUMBNAIL_SCENARIO = {
  l4: BASE_PARAMS,
  l7: { ...BASE_PARAMS, mode: "l7" },
} as const satisfies { l4: SimulationParams; l7: SimulationParams };

// Values copied from the recorded runs in evidence/verify/chain-of-responsibility/results.tsv
// (research/verify/chain-of-responsibility/run.sh, 2026-12-08, one machine, no Docker). The lab
// serves four endpoints two ways: each endpoint calling the checks itself ("direct"), or a chain
// of handlers that each answer or call next ("chain"). recordedRuns.test.ts checks every value
// against that file.

export const ENDPOINTS = ["orders", "users", "reports", "coupons"] as const;

/** One run of the order workload: 1000 requests from one IP, 200 with a token, budget 300. */
export interface OrderRun {
  readonly aliceOk: number;
  readonly status200: number;
  readonly status401: number;
  readonly status429: number;
  readonly limitCounted: number;
  readonly authRuns: number;
  readonly limitRuns: number;
  readonly routesRuns: number;
  readonly handlersPerRequest: number;
}

export const WORKLOAD = { requests: 1000, alice: 200, budget: 300 } as const;

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  caddyVersion: "v2.11.9",
  /** Adding an IP block list check: existing functions changed, added, lines added. */
  added: {
    direct: { changed: 4, added: 0, lines: 16 },
    chain: { changed: 1, added: 1, lines: 1 },
  },
  order: {
    authFirst: {
      aliceOk: 200,
      status200: 200,
      status401: 800,
      status429: 0,
      limitCounted: 200,
      authRuns: 1000,
      limitRuns: 200,
      routesRuns: 200,
      handlersPerRequest: 1.4,
    },
    limitFirst: {
      aliceOk: 60,
      status200: 60,
      status401: 240,
      status429: 700,
      limitCounted: 1000,
      authRuns: 300,
      limitRuns: 1000,
      routesRuns: 60,
      handlersPerRequest: 1.36,
    },
  } satisfies Record<string, OrderRun>,
  /** 100 requests with the token through a loopback server, 20 to unknown paths. */
  falloff: {
    unknown: 20,
    noTerminal: { status200: 100, emptyBodies: 20 },
    notFound: { status200: 80, status404: 20, emptyBodies: 0 },
  },
  /** go test -bench, one request, median of 6 runs, -cpu 1. */
  bench: {
    pass1: { ns: 75.37, allocs: 4 },
    pass4: { ns: 135.4, allocs: 7 },
    pass16: { ns: 583.9, allocs: 19 },
    rejectFirst16: { ns: 49.03, allocs: 3 },
  },
  /** caddy adapt --validate: HTTP handlers in chain order. */
  caddy: {
    sorted: ["authentication", "static_response"],
    literal: ["static_response", "authentication"],
    snippet: ["authentication", "static_response", "static_response", "static_response"],
  },
} as const;

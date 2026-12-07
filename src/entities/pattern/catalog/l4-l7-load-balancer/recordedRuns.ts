// Values copied from the recorded runs in evidence/verify/l4-l7-load-balancer/results.tsv
// (research/verify/l4-l7-load-balancer/run.sh, 2026-12-07). Local runs on one machine: Envoy
// v1.36.4 with the page's envoy.yaml in front of three Go backends a, b, c. Four clients send 200
// requests each, one after another. recordedRuns.test.ts checks every value against that file.

export interface RecordedRow {
  /** Requests answered by a, b and c. */
  readonly requests: readonly [number, number, number];
  /** Connections each backend accepted during the run. */
  readonly conns: readonly [number, number, number];
  readonly failed: number;
  readonly p50Ms: number;
  readonly p99Ms: number;
  /** The address the backend saw: the load balancer's or the client's. */
  readonly peer: "lb" | "client";
  /** What X-Forwarded-For carried. */
  readonly xff: "none" | "client";
}

export const RECORDED = {
  date: "2026-12-07",
  envoyImage: "envoyproxy/envoy:v1.36.4",
  clients: 4,
  requestsPerClient: 200,
  /** upstream_rq_retry_overflow during fail-l7-retry and fail-l7-retry-serial. */
  retryOverflow: 130,
  retryOverflowSerial: 0,
  rows: {
    "short-l4": {
      requests: [267, 266, 267],
      conns: [267, 266, 267],
      failed: 0,
      p50Ms: 3.04,
      p99Ms: 12.69,
      peer: "lb",
      xff: "none",
    },
    "keep-l4": {
      requests: [200, 400, 200],
      conns: [1, 2, 1],
      failed: 0,
      p50Ms: 0.47,
      p99Ms: 4.78,
      peer: "lb",
      xff: "none",
    },
    "keep-l7": {
      requests: [267, 266, 267],
      conns: [2, 2, 2],
      failed: 0,
      p50Ms: 0.85,
      p99Ms: 9.65,
      peer: "lb",
      xff: "client",
    },
    "fail-l4": {
      requests: [200, 400, 200],
      conns: [1, 2, 1],
      failed: 200,
      p50Ms: 0.56,
      p99Ms: 4.61,
      peer: "lb",
      xff: "none",
    },
    "fail-l7": {
      requests: [267, 266, 267],
      conns: [0, 0, 2],
      failed: 267,
      p50Ms: 0.59,
      p99Ms: 2.29,
      peer: "lb",
      xff: "client",
    },
    "fail-l7-retry": {
      requests: [335, 335, 130],
      conns: [0, 0, 157],
      failed: 130,
      p50Ms: 1.09,
      p99Ms: 31.81,
      peer: "lb",
      xff: "client",
    },
    "fail-l7-retry-serial": {
      requests: [100, 100, 0],
      conns: [0, 0, 100],
      failed: 0,
      p50Ms: 2.03,
      p99Ms: 26.42,
      peer: "lb",
      xff: "client",
    },
    "ip-l4": {
      requests: [0, 5, 0],
      conns: [0, 1, 0],
      failed: 0,
      p50Ms: 0.32,
      p99Ms: 1.1,
      peer: "lb",
      xff: "none",
    },
    "ip-l4-proxy-protocol": {
      requests: [5, 0, 0],
      conns: [1, 0, 0],
      failed: 0,
      p50Ms: 0.46,
      p99Ms: 1.57,
      peer: "client",
      xff: "none",
    },
    "ip-l7": {
      requests: [2, 1, 2],
      conns: [0, 0, 1],
      failed: 0,
      p50Ms: 0.35,
      p99Ms: 1.79,
      peer: "lb",
      xff: "client",
    },
    "cost-direct": {
      requests: [2000, 0, 0],
      conns: [1, 0, 0],
      failed: 0,
      p50Ms: 0.11,
      p99Ms: 1.11,
      peer: "client",
      xff: "none",
    },
    "cost-l4": {
      requests: [0, 2000, 0],
      conns: [0, 1, 0],
      failed: 0,
      p50Ms: 0.26,
      p99Ms: 2.0,
      peer: "lb",
      xff: "none",
    },
    "cost-l7": {
      requests: [667, 666, 667],
      conns: [0, 0, 0],
      failed: 0,
      p50Ms: 0.39,
      p99Ms: 5.56,
      peer: "lb",
      xff: "client",
    },
  } satisfies Record<string, RecordedRow>,
} as const;

export type RecordedScenario = keyof typeof RECORDED.rows;

/** Total requests in a recorded row. */
export const total = (row: RecordedRow): number =>
  row.requests[0] + row.requests[1] + row.requests[2];

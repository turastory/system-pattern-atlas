// Values copied from the recorded runs in evidence/verify/service-mesh/results.tsv
// (research/verify/service-mesh/run.sh, 2026-12-07). Local runs on one machine with no control
// plane: two Go services, each with an Envoy 1.36.4 sidecar (--concurrency 2) in its network
// namespace running the page's sidecar.yaml. recordedRuns.test.ts checks every value against
// that file.

export interface CallsRow {
  readonly calls: number;
  readonly failed: number;
  readonly appAttempts: number;
  readonly backReceived: number;
}

export const RECORDED = {
  date: "2026-12-07",
  envoyImage: "envoyproxy/envoy:v1.36.4",
  envoyVersion: "1.36.4",
  /** 2,000 sequential GETs on one kept-alive connection, after 200 not counted. */
  latency: {
    direct: { p50Ms: 0.096, p99Ms: 0.18 },
    mesh: { p50Ms: 0.342, p99Ms: 0.61 },
    directAgain: { p50Ms: 0.089, p99Ms: 0.237 },
    meshAgain: { p50Ms: 0.303, p99Ms: 0.488 },
  },
  /** docker stats right after the latency runs. */
  memoryMiB: { frontProxy: 15.34, backProxy: 15.66, backApp: 7.434 },
  mtls: {
    noCert: "remote error: tls: certificate required",
    plainHttp: "error",
    meshStatus: 200,
    backSawUri: "URI=spiffe://mesh.local/front",
  },
  /** back answers 503 for a seeded fifth of requests. */
  flaky: {
    direct: { calls: 1000, failed: 195, appAttempts: 1000, backReceived: 1000 },
    meshRetries0: { calls: 1000, failed: 200, appAttempts: 1000, backReceived: 1000 },
    meshRetries2: { calls: 1000, failed: 5, appAttempts: 1000, backReceived: 1232 },
  } satisfies Record<string, CallsRow>,
  /** front sidecar counters after the meshRetries2 run. */
  stats: { total: 1232, retry: 232, retrySuccess: 192 },
  /** back answers 503 to everything. */
  outage: {
    directApp2: { calls: 100, failed: 100, appAttempts: 300, backReceived: 300 },
    meshApp0: { calls: 100, failed: 100, appAttempts: 100, backReceived: 300 },
    meshApp2: { calls: 100, failed: 100, appAttempts: 300, backReceived: 900 },
  } satisfies Record<string, CallsRow>,
  /** back sleeps 2 s; the sidecar has timeout 1s and per_try_timeout 0.3s. */
  slow: { directStatus: 200, directMs: 2003, meshStatus: 504, meshMs: 958, backReceived: 3 },
} as const;

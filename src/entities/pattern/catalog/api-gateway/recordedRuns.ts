// Values copied from the recorded runs in evidence/verify/api-gateway/results.tsv
// (research/verify/api-gateway/run.sh, 2026-12-07). Local runs on one machine: Envoy 1.36.4
// (--concurrency 2) with the page's gateway.yaml in front of two Go services and an aggregation
// service, all in Docker. recordedRuns.test.ts checks every value against that file.

export const RECORDED = {
  date: "2026-12-07",
  envoyImage: "envoyproxy/envoy:v1.36.4",
  envoyVersion: "1.36.4",
  /** 50 calls each; orders counted what reached it. */
  auth: {
    noToken: { calls: 50, s401: 50, ordersReceived: 0 },
    wrongKey: { calls: 50, s401: 50, ordersReceived: 0 },
    /** A valid token for user-42 sent with "x-user-id: admin": orders saw user-42. */
    spoofedHeaderSeen: "user-42",
    /** The same header sent straight to orders:8080, past the gateway. */
    bypassSeen: "admin",
  },
  /** 100 calls from user-42 at once after a full bucket, then 10 from user-7. */
  limit: {
    user42: { calls: 100, s200: 20, s429: 80, ordersReceived: 20 },
    user7: { calls: 10, s200: 10 },
  },
  /** 2,000 sequential GETs on kept-alive connections, after 20 not counted. */
  hop: {
    direct: { p50Ms: 0.078, p99Ms: 0.292 },
    gateway: { p50Ms: 0.249, p99Ms: 0.582 },
    directAgain: { p50Ms: 0.083, p99Ms: 0.499 },
    gatewayAgain: { p50Ms: 0.256, p99Ms: 0.75 },
  },
  memoryMiB: { gateway: 15.48 },
  /** netem delays every packet the client sends by 25 ms; 100 screens of orders and users. */
  aggregate: {
    delayMs: 25,
    sequential: { p50Ms: 54.533, requests: 2 },
    parallel: { p50Ms: 27.348, requests: 2 },
    aggregated: { p50Ms: 27.645, requests: 1 },
  },
  /** gw-gateway stopped: 20 calls per route through it, 20 straight to orders. */
  down: { ordersErrors: 20, usersErrors: 20, directOk: 20 },
} as const;

// Values copied from the recorded runs in evidence/verify/lb-algorithms/results.tsv
// (research/verify/lb-algorithms/run.sh, 2026-12-07). Local runs on one machine: Go backends a, b,
// c answer in 10 ms and d in 40 ms, two workers each, behind nginx 1.30.8 with the page's
// nginx.conf or Envoy 1.36.4. Poisson arrivals, 180 per second for 20 s. recordedRuns.test.ts
// checks every value against that file.

export interface LoadRow {
  /** Requests each of a, b, c, d answered. */
  readonly requests: readonly [number, number, number, number];
  /** The most requests each backend held in flight, queued ones included. */
  readonly maxInFlight: readonly [number, number, number, number];
  readonly p50Ms: number;
  readonly p99Ms: number;
}

export interface KeyRow {
  /** Share of 10,000 keys whose server changed when a fifth server was added. */
  readonly moved: number;
  /** Share of keys that moved to the new server. */
  readonly toNew: number;
}

export const RECORDED = {
  date: "2026-12-07",
  nginxVersion: "1.30.8",
  envoyImage: "envoyproxy/envoy:v1.36.4",
  requests: 3620,
  load: {
    "nginx-round-robin": {
      requests: [905, 905, 905, 905],
      maxInFlight: [3, 3, 3, 9],
      p50Ms: 11.7,
      p99Ms: 131.1,
    },
    "nginx-least-conn": {
      requests: [1062, 1048, 1042, 468],
      maxInFlight: [3, 3, 3, 3],
      p50Ms: 11.6,
      p99Ms: 44.2,
    },
    "nginx-random-two": {
      requests: [1018, 1045, 1025, 532],
      maxInFlight: [3, 3, 3, 3],
      p50Ms: 11.7,
      p99Ms: 48.6,
    },
    "envoy-round-robin": {
      requests: [905, 905, 905, 905],
      maxInFlight: [2, 2, 2, 9],
      p50Ms: 12.3,
      p99Ms: 128.5,
    },
    "envoy-least-request": {
      requests: [1009, 1013, 1015, 583],
      maxInFlight: [4, 5, 4, 5],
      p50Ms: 12.3,
      p99Ms: 66.3,
    },
    "envoy-random": {
      requests: [873, 889, 929, 929],
      maxInFlight: [5, 4, 5, 23],
      p50Ms: 12.6,
      p99Ms: 368.4,
    },
  } satisfies Record<string, LoadRow>,
  keys: {
    "nginx-hash": { moved: 0.8007, toNew: 0.2026 },
    "nginx-hash-consistent": { moved: 0.1679, toNew: 0.1679 },
    "envoy-ring-hash": { moved: 0.3052, toNew: 0.2028 },
    "envoy-maglev": { moved: 0.1963, toNew: 0.1952 },
  } satisfies Record<string, KeyRow>,
} as const;

/** A share as a percent with two decimals: 0.8007 to "80.07". */
export const percent = (share: number): string => (share * 100).toFixed(2);

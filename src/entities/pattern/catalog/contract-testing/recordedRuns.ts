// Values copied from the recorded runs in evidence/verify/contract-testing/results.tsv
// (research/verify/contract-testing/run.sh, 2026-12-08, one machine, no Docker). The lab has
// order-web (the consumer, site/src/snippets/contract-testing/orderClient.ts) and order-api (the
// provider) in four releases, and five suites run in vitest against each release.
// recordedRuns.test.ts checks every value against that file.

export const RELEASES = ["v1", "v2", "v3", "v4"] as const;
export type Release = (typeof RELEASES)[number];

export const SUITES = [
  "provider_unit",
  "consumer_stub",
  "real_call",
  "stub_check",
  "pact_verify",
] as const;
export type Suite = (typeof SUITES)[number];

/** What each release changed in order-api. */
export const CHANGE: Record<Release, string> = {
  v1: "as written",
  v2: "totalCents renamed to amountCents",
  v3: "createdAt dropped",
  v4: "status renamed to state in the cancel answer",
};

/** Failed tests per suite and release (every suite exits 1 exactly when this is above 0). */
export const FAILED: Record<Release, Record<Suite, number>> = {
  v1: { provider_unit: 0, consumer_stub: 0, real_call: 0, stub_check: 0, pact_verify: 0 },
  v2: { provider_unit: 0, consumer_stub: 0, real_call: 1, stub_check: 1, pact_verify: 1 },
  v3: { provider_unit: 0, consumer_stub: 0, real_call: 0, stub_check: 0, pact_verify: 0 },
  v4: { provider_unit: 0, consumer_stub: 0, real_call: 1, stub_check: 1, pact_verify: 0 },
};

export const RECORDED = {
  date: "2026-12-08",
  node: "v24.21.0",
  cpu: "Apple M4 Pro",
  pactJs: "17.1.4",
  pactCore: "20.2.0",
  vitest: "5.1.1",
  /** node_modules/@pact-foundation after npm ci (pact, pact-core and its native library). */
  installKb: 14_524,
  /** Tests per suite. */
  tests: { provider_unit: 5, consumer_stub: 2, real_call: 2, stub_check: 2, pact_verify: 1 },
  /** Median of 5 runs of each suite file's start-to-end time in vitest, release v2. */
  medianMs: {
    provider_unit: 23,
    consumer_stub: 21,
    real_call: 22,
    stub_check: 23,
    pact_verify: 226,
  },
  consumerPactMedianMs: 13,
  pactFile: {
    bytes: 1_619,
    spec: "4.0",
    interactions: 1,
    covers: "GET /orders/42",
    fields: ["currency", "id", "totalCents"],
  },
  /** The calls order-web makes. */
  consumerCalls: ["GET /orders/:id", "POST /orders/:id/cancel"],
  realGet: {
    v1: "129.00 KRW",
    v2: "NaN KRW",
    v3: "129.00 KRW",
    v4: "129.00 KRW",
  },
  realCancel: {
    v1: "order 42: cancelled",
    v2: "order 42: cancelled",
    v3: "order 42: cancelled",
    v4: "order 42: undefined",
  },
  mismatch: "Actual map is missing the following keys: totalCents",
} as const;

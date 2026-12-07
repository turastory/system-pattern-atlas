/*
 * The hexagonal-architecture runs recorded by research/verify/hexagonal-architecture/run.sh on
 * 2026-12-07 (Node v24.21.0, node:sqlite and node:http, in process on one machine, no Docker),
 * copied from site/evidence/verify/hexagonal-architecture/results.tsv. recordedRuns.test.ts checks
 * every number against that file. Times are medians of 30 local runs of the six-case suite.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): a hexagon with the order rules inside. On its left a
 * driving adapter (a test, then HTTP, then the CLI) sends one order in; on its right the storage
 * adapter changes (memory, SQLite, file) while the core stays the same. The viewer should notice
 * that only the pieces on the edges change.
 */

/** The six use case tests, in run order. */
export const CASE_IDS = ["placed", "quantity", "sku", "stock", "declined", "total"] as const;
export type CaseId = (typeof CASE_IDS)[number];

export type CaseOutcome = "pass" | "sqlite_error" | "conn_refused";

export interface SuiteRun {
  readonly cases: Readonly<Record<CaseId, CaseOutcome>>;
  /** Median ms of 30 runs of the whole suite, setup included; absent when it was not timed. */
  readonly medianMs?: number;
}

const allPass: Record<CaseId, CaseOutcome> = {
  placed: "pass",
  quantity: "pass",
  sku: "pass",
  stock: "pass",
  declined: "pass",
  total: "pass",
};

export const SUITES = {
  /** Direct version, empty database file and no payment service. */
  directNoInfra: {
    cases: {
      placed: "sqlite_error",
      quantity: "pass",
      sku: "sqlite_error",
      stock: "sqlite_error",
      declined: "sqlite_error",
      total: "sqlite_error",
    },
  },
  /** Direct version, seeded database file, no payment service. */
  directDbOnly: {
    cases: {
      placed: "conn_refused",
      quantity: "pass",
      sku: "pass",
      stock: "pass",
      declined: "conn_refused",
      total: "conn_refused",
    },
  },
  /** Direct version with a fresh seeded SQLite file per test and the payment stub. */
  direct: { cases: allPass, medianMs: 14.556 },
  /** Core through ports, in-memory store and fake payments. */
  hexUnit: { cases: allPass, medianMs: 0.006 },
  /** Core through ports, SQLite adapter and HTTP payments adapter. */
  hexIntegration: { cases: allPass, medianMs: 16.033 },
} as const satisfies Record<string, SuiteRun>;

export type SuiteName = keyof typeof SUITES;

export const passedOf = (suite: SuiteRun) =>
  CASE_IDS.filter((id) => suite.cases[id] === "pass").length;

/** Moving storage from SQLite to a JSON file. */
export const SWAP = {
  /** Lines added and removed in direct/placeOrder.ts, the file that holds the order rules. */
  direct: { files: 1, added: 23, removed: 26, rulesFileLines: 38 },
  /** hex: core/order.ts untouched, main.ts edited, adapters/fileStore.ts added. */
  hex: { coreLines: 0, mainAdded: 2, mainRemoved: 2, newAdapterLines: 23, filesChanged: 1 },
  /** Suites that passed after the swap. */
  after: { direct: 6, hexIntegration: 6, hexUnit: 6 },
} as const;

/** One order of 3 pens through two driving adapters on the same SQLite file. */
export const DRIVERS = {
  http: { status: 201, body: { status: "placed", orderId: 1, total: 900 }, lines: 14 },
  cli: { body: { status: "placed", orderId: 2, total: 900 }, lines: 6 },
  /** The CLI asked for a 4,000 lamp; the stub declines charges above 2,000. */
  cliDeclined: { body: { status: "rejected", reason: "payment_declined" } },
} as const;

/** Size of the two lab variants as written, before the swap. */
export const SIZE = {
  direct: { files: 1, lines: 38 },
  hex: { files: 8, lines: 126, coreLines: 36 },
} as const;

export const THUMBNAIL_SCENARIO = {
  /** Driving adapters on the left and storage adapters on the right, one pair per beat. */
  beats: [
    { driver: "test", store: "memory" },
    { driver: "http", store: "sqlite" },
    { driver: "cli", store: "file" },
  ],
  beatMs: 2_400,
  stillAtMs: 3_400,
} as const;

// Values copied from the recorded runs in evidence/verify/builder/results.tsv
// (research/verify/builder/run.sh, 2026-12-07, one machine, no Docker). The lab in
// research/verify/builder/lab builds one HTTP client four ways with twelve call sites each:
// positional constructor arguments, a Config struct, a builder with Build() and Go functional
// options; state "added" adds one setting (max connections) to the library only.
// recordedRuns.test.ts checks every value against that file.

export type Variant = "positional" | "config" | "builder" | "funcopts";

export const VARIANTS: readonly Variant[] = ["positional", "config", "builder", "funcopts"];

/** The settings a call site can give besides the base URL, in positional order. */
export type Setting = "timeout" | "retries" | "userAgent" | "cert" | "key";

export const SETTINGS: readonly Setting[] = ["timeout", "retries", "userAgent", "cert", "key"];

/** The twelve call sites and the settings each one wants (lab/tools/gen.py, SITES). */
export const CALL_SITES: readonly {
  readonly service: string;
  readonly wants: readonly Setting[];
}[] = [
  { service: "inventory", wants: ["timeout"] },
  { service: "pricing", wants: ["timeout", "retries"] },
  { service: "shipping", wants: [] },
  { service: "index", wants: ["userAgent"] },
  { service: "suggest", wants: ["timeout", "retries"] },
  { service: "ranking", wants: ["timeout"] },
  { service: "payments", wants: ["retries", "cert", "key"] },
  { service: "invoices", wants: ["cert", "key"] },
  { service: "tax", wants: [] },
  { service: "audit", wants: ["retries"] },
  { service: "users", wants: ["userAgent"] },
  { service: "reports", wants: ["timeout"] },
];

/** The call sites that ask for 0 retries. */
export const ZERO_RETRY_SITES = ["payments", "audit"] as const;

export const RECORDED = {
  date: "2026-12-07",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  node: "v24.21.0",
  tsc: "6.0.3",
  /** go/ast over the "before" state: call sites, values written there, library code lines. */
  count: {
    positional: { sites: 12, values: 72, libLines: 32 },
    config: { sites: 12, values: 27, libLines: 49 },
    builder: { sites: 12, values: 27, libLines: 46 },
    funcopts: { sites: 12, values: 27, libLines: 46 },
  } satisfies Record<Variant, unknown>,
  /** Compile errors in the unchanged call sites once max connections is added, and the library diff. */
  added: {
    positional: { broken: 12, libAdded: 4, libRemoved: 2 },
    config: { broken: 0, libAdded: 7, libRemoved: 1 },
    builder: { broken: 0, libAdded: 6, libRemoved: 0 },
    funcopts: { broken: 0, libAdded: 6, libRemoved: 0 },
  } satisfies Record<Variant, unknown>,
  /** Retries the payments and audit clients ended up with; both call sites ask for 0. */
  retriesAskedZero: {
    positional: [0, 0],
    config: [3, 3],
    builder: [0, 0],
    funcopts: [0, 0],
  } satisfies Record<Variant, readonly [number, number]>,
  /** go test -bench on building one client with three settings, median of 6 runs, -cpu 1. */
  bench: {
    positional: { ns: 18.05, allocs: 1, bytes: 80 },
    config: { ns: 23.69, allocs: 1, bytes: 80 },
    builder: { ns: 23.54, allocs: 1, bytes: 80 },
    funcopts: { ns: 25.97, allocs: 1, bytes: 80 },
  } satisfies Record<Variant, unknown>,
  /** go test -gcflags=-m on the functional-options benchmark line. */
  escape: { closuresNotEscaping: 3, closuresToHeap: 0 },
  /** tsc on the TypeScript lab: a positional function and an options object. */
  ts: {
    before: { positional: 0, options: 0 },
    added: { positional: 12, options: 0 },
    exact: { errors: 1, code: "TS2379" },
    loose: { errors: 0 },
    /** node running the loose build: what `retries: undefined` became after the spread. */
    runtimeLoose: "undefined",
  },
} as const;

/** Values the call sites actually needed: the base URL plus each wanted setting. */
export const wantedValues = (): number =>
  CALL_SITES.reduce((sum, site) => sum + 1 + site.wants.length, 0);

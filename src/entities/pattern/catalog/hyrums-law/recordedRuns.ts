// Values copied from the recorded runs in evidence/verify/hyrums-law/results.tsv
// (research/verify/hyrums-law/run.sh, 2026-12-09, one machine, no Docker). The lab is a
// constructed example: an inventory library whose release 1.4.1 makes five changes that keep its
// documented contract, and ten constructed consumers. The tag-order counts come from Go map
// iteration order, which differs between runs, so a new run records other counts. The population
// numbers come from a seeded model, not from real users. recordedRuns.test.ts checks every value
// against that file.

export type Change = "error-text" | "tie-order" | "json-key-order" | "tag-order" | "nil-when-empty";

export const CHANGES: readonly Change[] = [
  "error-text",
  "tie-order",
  "json-key-order",
  "tag-order",
  "nil-when-empty",
];

export interface Consumer {
  readonly name: string;
  readonly relies: Change;
  /** Reads behaviour outside the documented contract. */
  readonly fragile: boolean;
}

/** The ten consumers in research/verify/hyrums-law/lab/consumers/consumers.go, in order. */
export const CONSUMERS: readonly Consumer[] = [
  { name: "log-parser", relies: "error-text", fragile: true },
  { name: "errors-is", relies: "error-text", fragile: false },
  { name: "oldest-cheapest", relies: "tie-order", fragile: true },
  { name: "cheapest-price", relies: "tie-order", fragile: false },
  { name: "golden-json", relies: "json-key-order", fragile: true },
  { name: "decoded-json", relies: "json-key-order", fragile: false },
  { name: "primary-tag", relies: "tag-order", fragile: true },
  { name: "has-tag", relies: "tag-order", fragile: false },
  { name: "js-client", relies: "nil-when-empty", fragile: true },
  { name: "decoded-array", relies: "nil-when-empty", fragile: false },
];

export interface Broken {
  readonly name: string;
  readonly failed: number;
  readonly runs: number;
}

export interface PopulationRow {
  readonly users: number;
  readonly depended: number;
  readonly expected: number;
  readonly sd: number;
  readonly watchers: number;
  readonly watchersExpected: number;
}

export const RECORDED = {
  date: "2026-12-09",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  /** Consumers each variant broke: 1.4.0, each change alone, and 1.4.1 with all five. */
  variants: {
    "1.4.0": [] as readonly Broken[],
    "error-text": [{ name: "log-parser", failed: 1, runs: 1 }],
    "tie-order": [{ name: "oldest-cheapest", failed: 1, runs: 1 }],
    "json-key-order": [{ name: "golden-json", failed: 1, runs: 1 }],
    "tag-order": [{ name: "primary-tag", failed: 243, runs: 1000 }],
    "nil-when-empty": [{ name: "js-client", failed: 1, runs: 1 }],
    "1.4.1": [
      { name: "log-parser", failed: 1000, runs: 1000 },
      { name: "oldest-cheapest", failed: 1000, runs: 1000 },
      { name: "golden-json", failed: 1000, runs: 1000 },
      { name: "primary-tag", failed: 280, runs: 1000 },
      { name: "js-client", failed: 1000, runs: 1000 },
    ],
  } satisfies Record<"1.4.0" | Change | "1.4.1", readonly Broken[]>,
  /** The model: 40 behaviours, dependence probabilities from 1/10 to 1/10,000 (log spaced). */
  population: {
    behaviours: 40,
    high: 0.1,
    low: 0.0001,
    /** Probability of the behaviour whose dependents are counted (`watchers`). */
    watchP: 0.001,
    rows: [
      { users: 1, depended: 0, expected: 0.62, sd: 0.76, watchers: 0, watchersExpected: 0 },
      { users: 10, depended: 4, expected: 4.9, sd: 1.75, watchers: 0, watchersExpected: 0.01 },
      { users: 100, depended: 14, expected: 16.74, sd: 1.96, watchers: 0, watchersExpected: 0.1 },
      { users: 1000, depended: 26, expected: 29.26, sd: 1.85, watchers: 0, watchersExpected: 1 },
      { users: 10000, depended: 39, expected: 38.57, sd: 1.04, watchers: 9, watchersExpected: 10 },
      {
        users: 100000,
        depended: 40,
        expected: 40,
        sd: 0.01,
        watchers: 108,
        watchersExpected: 100,
      },
    ] satisfies readonly PopulationRow[],
  },
  /** First key of a 3-key Go map over 1000 range loops. */
  mapOrder: { loops: 1000, kitchen: 723, gift: 154, ceramic: 123 },
  godebug: {
    default: { defaultGodebug: "", recovered: "*runtime.PanicNilError" },
    panicnil: { defaultGodebug: "panicnil=1", recovered: "<nil>" },
    misspelt: 'unknown godebug "panicnill"',
  },
} as const;

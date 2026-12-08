// Values copied from the recorded runs in evidence/verify/semantic-versioning/results.tsv
// (research/verify/semantic-versioning/run.sh, 2026-12-08, one machine, no Docker). A constructed
// example: a price-formatting library @lab/money (Go: example.com/money) published at 1.2.0,
// 1.3.0 (feature), 1.3.1 (fix) and a backward incompatible change to format, once mislabelled as
// 1.4.0 and once as 2.0.0. The consumer calls format(1999) and expects "$19.99". npm installed
// the consumer's ranges from a registry that served the lab tarballs; Go used a file:// proxy.
// recordedRuns.test.ts checks every value against that file.

export type Check = "PASS" | "FAIL";

export interface NpmScenario {
  readonly published: readonly string[];
  readonly range: string;
  readonly installed: string;
  readonly check: Check;
  /** What the consumer's format call returned, or the error it threw. */
  readonly out: string;
}

const BROKEN = "TypeError: format expects { cents, currency }";

export const RECORDED = {
  date: "2026-12-08",
  npmVersion: "11.19.0",
  node: "v24.21.0",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  npm: {
    mislabel: {
      published: ["1.2.0", "1.3.0", "1.3.1", "1.4.0"],
      range: "^1.2.0",
      installed: "1.4.0",
      check: "FAIL",
      out: BROKEN,
    },
    major: {
      published: ["1.2.0", "1.3.0", "1.3.1", "2.0.0"],
      range: "^1.2.0",
      installed: "1.3.1",
      check: "PASS",
      out: "$19.99",
    },
    repair: {
      published: ["1.2.0", "1.3.0", "1.3.1", "1.4.0", "1.5.0", "2.0.0"],
      range: "^1.2.0",
      installed: "1.5.0",
      check: "PASS",
      out: "$19.99",
    },
    zero: {
      published: ["0.2.0", "0.2.1", "0.3.0"],
      range: "^0.2.0",
      installed: "0.2.1",
      check: "PASS",
      out: "hello-world",
    },
  } satisfies Record<string, NpmScenario>,
  /** npm outdated after the major scenario's install. */
  outdated: { current: "1.3.1", wanted: "1.3.1", latest: "2.0.0" },
  tilde: { range: "~1.2.0", installed: "1.2.0", check: "PASS" },
  exact: { range: "1.3.1", installed: "1.3.1", check: "PASS" },
  /** One consumer through time: install with 1.3.1 newest, then 1.4.0 is published. */
  lock: [
    { command: "npm install", installed: "1.3.1", check: "PASS" },
    { command: "npm ci", installed: "1.3.1", check: "PASS" },
    { command: "npm update", installed: "1.4.0", check: "FAIL" },
  ],
  lockUnchangedByCi: true,
  goRun: {
    mislabel: {
      published: ["v1.2.0", "v1.3.0", "v1.3.1", "v1.4.0"],
      /** go list -m before any upgrade: MVS keeps the required v1.2.0. */
      start: "v1.2.0",
      /** go list -m -u example.com/money */
      update: "example.com/money v1.2.0 [v1.4.0]",
      afterGet: "v1.4.0",
      check: "FAIL",
      error:
        "shop.go:8:22: cannot use cents (variable of type int64) as money.Amount value in argument to money.Format",
    },
    major: {
      versionsV1: ["v1.2.0", "v1.3.0", "v1.3.1"],
      versionsV2: ["v2.0.0"],
      afterGet: "v1.3.1",
      check: "PASS",
    },
    nosuffix: {
      error: "go: example.com/money@v2.0.0: invalid version: should be v0 or v1, not v2",
      after: "v1.2.0",
    },
  },
} as const;

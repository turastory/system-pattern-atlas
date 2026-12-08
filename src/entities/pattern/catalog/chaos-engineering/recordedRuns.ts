// Values copied from the recorded runs in evidence/verify/chaos-engineering/results.tsv
// (research/verify/chaos-engineering/run.sh, 2026-12-08, one machine, no Docker, no cluster).
// The lab in research/verify/chaos-engineering/lab runs a checkout service, its recommendations
// dependency and a load generator inside go test on testing/synctest's fake clock, with the
// injector, monitor and verdict from site/src/snippets/chaos-engineering/experiment.go.
// recordedRuns.test.ts checks every value against that file.

import type { Verdict } from "@/snippets/chaos-engineering/chaosExperiment";

export const RECORDED = {
  date: "2026-12-08",
  go: "go1.26.0",
  cpu: "Apple M4 Pro",
  kubeconform: "v0.8.0",
  chaosMesh: "v2.8.9",
  config: {
    seconds: 60,
    rps: 100,
    users: 1000,
    percent: 5,
    delayMs: 2000,
    timeoutFixMs: 150,
    pool: 16,
    clientTimeoutMs: 1000,
    steadyMinSuccess: 0.995,
    steadyMaxP99Ms: 250,
    checkEveryS: 1,
    abortMinSuccess: 0.95,
    failureThreshold: 3,
  },
  /** Monitor checks until the abort: second, experiment requests ok, finished since last check. */
  checks: [
    { second: 1, ok: 0, finished: 0 },
    { second: 2, ok: 0, finished: 5 },
    { second: 3, ok: 0, finished: 4 },
    { second: 4, ok: 0, finished: 4 },
  ],
  /** kubeconform -strict on workflow.yaml and on four broken copies: what each copy wrote. */
  validation: {
    workflow: { exit: 0 },
    broken: [
      { name: "typo", path: "/spec/templates/2", wrote: "abortWithStatusChecks: true" },
      {
        name: "mode",
        path: "/spec/templates/1/networkChaos/mode",
        wrote: "mode: fixed-percentage",
      },
      {
        name: "statuscheck_mode",
        path: "/spec/templates/2/statusCheck/mode",
        wrote: "mode: Continous",
      },
      {
        name: "threshold_string",
        path: "/spec/templates/2/statusCheck/failureThreshold",
        wrote: 'failureThreshold: "3"',
      },
    ],
  },
} as const;

export type RunVerdict = Verdict | "no-control";

export interface RecordedRun {
  readonly experiment: {
    readonly requests: number;
    readonly ok: number;
    readonly p99Ms: number;
    readonly fallbacks: number;
  };
  readonly control: { readonly requests: number; readonly ok: number; readonly p99Ms: number };
  readonly all: { readonly requests: number; readonly failed: number; readonly p99Ms: number };
  readonly maxQueue: number;
  /** -1 when the monitor did not abort. */
  readonly abortedAtS: number;
  /** -1 when no request failed. */
  readonly firstFailMs: number;
  readonly verdict: RunVerdict;
}

/** Every recorded run, named as in results.tsv (run_<snake_case>). */
export const RUNS = {
  baseline: {
    experiment: { requests: 276, ok: 276, p99Ms: 69, fallbacks: 0 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 0, p99Ms: 67 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: -1,
    verdict: "holds",
  },
  latencyBug5: {
    experiment: { requests: 276, ok: 0, p99Ms: 1000, fallbacks: 0 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 276, p99Ms: 1000 },
    maxQueue: 2,
    abortedAtS: -1,
    firstFailMs: 80,
    verdict: "disproved",
  },
  latencyFix5: {
    experiment: { requests: 276, ok: 276, p99Ms: 152, fallbacks: 276 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 0, p99Ms: 152 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: -1,
    verdict: "holds",
  },
  errorBug5: {
    experiment: { requests: 276, ok: 0, p99Ms: 2, fallbacks: 0 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 276, p99Ms: 66 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: 80,
    verdict: "disproved",
  },
  errorFix5: {
    experiment: { requests: 276, ok: 276, p99Ms: 2, fallbacks: 276 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 0, p99Ms: 66 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: -1,
    verdict: "holds",
  },
  blackholeBug5: {
    experiment: { requests: 276, ok: 0, p99Ms: 1000, fallbacks: 0 },
    control: { requests: 300, ok: 18, p99Ms: 1000 },
    all: { requests: 6000, failed: 5668, p99Ms: 1000 },
    maxQueue: 5652,
    abortedAtS: -1,
    firstFailMs: 80,
    verdict: "inconclusive",
  },
  blackholeFix5: {
    experiment: { requests: 276, ok: 276, p99Ms: 152, fallbacks: 276 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 0, p99Ms: 152 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: -1,
    verdict: "holds",
  },
  latencyBug100: {
    experiment: { requests: 6000, ok: 0, p99Ms: 1000, fallbacks: 0 },
    control: { requests: 0, ok: 0, p99Ms: 0 },
    all: { requests: 6000, failed: 6000, p99Ms: 1000 },
    maxQueue: 5520,
    abortedAtS: -1,
    firstFailMs: 0,
    verdict: "no-control",
  },
  latencyFix100: {
    experiment: { requests: 6000, ok: 6000, p99Ms: 152, fallbacks: 6000 },
    control: { requests: 0, ok: 0, p99Ms: 0 },
    all: { requests: 6000, failed: 0, p99Ms: 152 },
    maxQueue: 0,
    abortedAtS: -1,
    firstFailMs: -1,
    verdict: "no-control",
  },
  latencyBug5Abort: {
    experiment: { requests: 276, ok: 257, p99Ms: 1000, fallbacks: 0 },
    control: { requests: 300, ok: 300, p99Ms: 57 },
    all: { requests: 6000, failed: 19, p99Ms: 70 },
    maxQueue: 0,
    abortedAtS: 4,
    firstFailMs: 80,
    verdict: "disproved",
  },
  blackholeBug5Abort: {
    experiment: { requests: 276, ok: 261, p99Ms: 1000, fallbacks: 0 },
    control: { requests: 300, ok: 300, p99Ms: 106 },
    all: { requests: 6000, failed: 15, p99Ms: 354 },
    maxQueue: 59,
    abortedAtS: 4,
    firstFailMs: 80,
    verdict: "disproved",
  },
} as const satisfies Record<string, RecordedRun>;

export type RunName = keyof typeof RUNS;

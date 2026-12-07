/*
 * The runbook runs recorded by research/verify/runbook/run.sh on 2026-12-07 (Prometheus 3.8.0,
 * Node v24.21.0, colima on one machine), copied from site/evidence/verify/runbook/results.tsv.
 * recordedRuns.test.ts checks every number against that file.
 *
 * Command and query times are measured. `operatorS` is the model's reading and typing time for
 * one written step (40 s, an assumption); the executable runbook has none.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO): two step timelines of the same fix on one seconds
 * axis. Top: the operator follows the written runbook, five steps with 40 s of reading and typing
 * each, done at 217 s. Bottom: the executable runbook, done at 16.4 s, nearly all of it waiting
 * for the error counter to settle. The viewer should notice how short the bottom row is.
 */

export type StepStatus = "ok" | "fail" | "misread" | "skipped";

export interface RecordedStep {
  readonly id: "s1" | "s2" | "s3" | "s4" | "s5";
  readonly operatorS: number;
  readonly commandMs: number;
  readonly status: StepStatus;
}

export interface RecordedRun {
  readonly steps: readonly RecordedStep[];
  readonly outcome: "fixed" | "resolved_as_false_alarm" | "stopped";
  /** Seconds from the first step to the end (written runs: model operator time included). */
  readonly totalS: number;
}

const skipped = (id: RecordedStep["id"]): RecordedStep => ({
  id,
  operatorS: 0,
  commandMs: 0,
  status: "skipped",
});

export const RECORDED = {
  writtenCurrent: {
    steps: [
      { id: "s1", operatorS: 40, commandMs: 12, status: "ok" },
      { id: "s2", operatorS: 40, commandMs: 568, status: "ok" },
      { id: "s3", operatorS: 40, commandMs: 420, status: "ok" },
      { id: "s4", operatorS: 40, commandMs: 256, status: "ok" },
      { id: "s5", operatorS: 40, commandMs: 16_155, status: "ok" },
    ],
    outcome: "fixed",
    totalS: 217,
  },
  writtenStale: {
    steps: [
      { id: "s1", operatorS: 40, commandMs: 12, status: "misread" },
      skipped("s2"),
      skipped("s3"),
      skipped("s4"),
      skipped("s5"),
    ],
    outcome: "resolved_as_false_alarm",
    totalS: 40,
  },
  execStale: {
    steps: [
      { id: "s1", operatorS: 0, commandMs: 8, status: "fail" },
      skipped("s2"),
      skipped("s3"),
      skipped("s4"),
      skipped("s5"),
    ],
    outcome: "stopped",
    totalS: 0,
  },
  execCurrent: {
    steps: [
      { id: "s1", operatorS: 0, commandMs: 3, status: "ok" },
      { id: "s2", operatorS: 0, commandMs: 133, status: "ok" },
      { id: "s3", operatorS: 0, commandMs: 112, status: "ok" },
      { id: "s4", operatorS: 0, commandMs: 109, status: "ok" },
      { id: "s5", operatorS: 0, commandMs: 16_069, status: "ok" },
    ],
    outcome: "fixed",
    totalS: 16.4,
  },
} as const satisfies Record<string, RecordedRun>;

export type RunName = keyof typeof RECORDED;

/** The page as Prometheus served it from /api/v1/alerts once it fired. */
export const RECORDED_ALERT = {
  alertname: "RecordWritesFailing",
  /** From the disk filling to state firing; the rule has `for: 1m`. */
  firedAfterMs: 62_601,
  forS: 60,
  severity: "page",
  runbookUrl: "https://runbooks.example.com/records-api/record-writes-failing",
  /** Failed writes per second while the stale written runbook had the alert resolved. */
  errorRateAfterFalseAlarm: 10,
} as const;

export interface Span {
  readonly from: number;
  readonly to: number;
  readonly part: "operator" | "command";
}

/** A step's spans on a seconds axis, laid end to end from 0 in step order. */
export function spansOf(
  run: RecordedRun,
): { id: RecordedStep["id"]; status: StepStatus; spans: Span[] }[] {
  let t = 0;
  return run.steps.map((step) => {
    const spans: Span[] = [];
    if (step.status === "skipped") return { id: step.id, status: step.status, spans };
    if (step.operatorS > 0) spans.push({ from: t, to: (t += step.operatorS), part: "operator" });
    spans.push({ from: t, to: (t += step.commandMs / 1000), part: "command" });
    return { id: step.id, status: step.status, spans };
  });
}

export const THUMBNAIL_SCENARIO = {
  runs: ["writtenCurrent", "execCurrent"] as const satisfies readonly RunName[],
  axisS: 230,
  /** Run seconds per animation second. */
  secondsPerSecond: 40,
  periodMs: 8_000,
  stillAtMs: 6_000,
} as const;

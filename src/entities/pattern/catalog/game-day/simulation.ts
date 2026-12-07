/**
 * A small game day as recorded runs (research/verify/game-day, copied to recordedRuns.ts). Local
 * runs on one machine: every container shares a colima VM on the host. Two instances of a Go
 * service (4 workers of 15 ms each, a queue of 8, 503 when the queue is full) sit behind nginx;
 * Prometheus 3.8.0 scrapes them and evaluates the alert rules every second; a load generator
 * sends a fixed rate through nginx. Each experiment states a hypothesis, injects one fault,
 * watches the alerts every 500 ms, runs the runbook step, and aborts when its abort condition
 * holds:
 * - gd/kill: 100 req/s, gd-app1 killed at 20 s, started again 10 s after InstanceDown fires;
 * - gd/burst: 100 req/s, half the requests answer 500 from 20 s to 140 s, with the rules as they
 *   were before the game day (ErrorRatioHigh `for: 5m`);
 * - gd/overload: 300 req/s, gd-app1 killed at 15 s, aborted when the 5xx share over 5 s is above
 *   5% three checks in a row;
 * - gd/rerun: gd/burst again with the fixed rule (`for: 1m`).
 *
 * Thumbnail scenario (THUMB): the same bad config twice. Top, before the fix: half the requests
 * fail (red) for two minutes while the alert row stays amber (pending) and never turns red.
 * Bottom, after the fix: the same red stretch, and the alert row turns red about 73 s in.
 */
import { RECORDED } from "@/entities/pattern/catalog/game-day/recordedRuns";

export const RUNS = ["gd/kill", "gd/burst", "gd/overload", "gd/rerun"] as const;
export type RunId = (typeof RUNS)[number];

/** The value of `metric` recorded by `node` in `run`. */
export function recorded(run: string, node: string, metric: string): string {
  const found = RECORDED.rows.find(
    (row) => row.run === run && row.node === node && row.metric === metric,
  );
  if (!found) throw new Error(`no recorded row ${run} ${node} ${metric}`);
  return found.value;
}

const ACTION_KINDS = ["inject", "runbook", "revert", "abort"] as const;
export type ActionKind = (typeof ACTION_KINDS)[number];
export type Verdict = "pass" | "fail" | "aborted";

export interface AlertSpan {
  /** Seconds from the load start. */
  readonly from: number;
  readonly to: number;
  readonly state: "pending" | "firing";
}

export interface ExperimentRun {
  readonly run: RunId;
  readonly alert: string;
  readonly seconds: number;
  readonly okPerSecond: readonly number[];
  readonly failedPerSecond: readonly number[];
  readonly alertSpans: readonly AlertSpan[];
  /** Runner actions, seconds from the load start. */
  readonly actions: readonly { readonly at: number; readonly kind: ActionKind }[];
  readonly injectAt: number;
  /** The hypothesis's deadline for the page, seconds after the injection. */
  readonly withinS: number;
  readonly detectS: number | null;
  readonly failed: number;
  readonly success: number;
  readonly verdict: Verdict;
}

const ALERT: Record<RunId, string> = {
  "gd/kill": "InstanceDown",
  "gd/burst": "ErrorRatioHigh",
  "gd/overload": "InstanceDown",
  "gd/rerun": "ErrorRatioHigh",
};

const list = (run: string, metric: string) => recorded(run, "load", metric).split(",").map(Number);

function parse(run: RunId): ExperimentRun {
  const alert = ALERT[run];
  const okPerSecond = list(run, "ok_per_second");
  const seconds = okPerSecond.length;
  const rows = RECORDED.rows.filter((row) => row.run === run);
  const actions = rows
    .filter((row) => row.node === "runner" && ACTION_KINDS.includes(row.metric as ActionKind))
    .map((row) => ({ at: row.tMs / 1000, kind: row.metric as ActionKind }));
  const changes = rows
    .filter((row) => row.node === "prometheus" && row.value.startsWith(`${alert} `))
    .map((row) => ({ at: row.tMs / 1000, state: row.value.split(" ")[1] ?? "" }));
  const alertSpans: AlertSpan[] = [];
  changes.forEach((change, index) => {
    if (change.state !== "pending" && change.state !== "firing") return;
    alertSpans.push({
      from: change.at,
      to: changes[index + 1]?.at ?? seconds,
      state: change.state,
    });
  });
  const detect = recorded(run, "derived", "detect_s");
  const verdict = rows.find((row) => row.node === "derived" && row.metric === "verdict");
  return {
    run,
    alert,
    seconds,
    okPerSecond,
    failedPerSecond: list(run, "failed_per_second"),
    alertSpans,
    actions,
    injectAt: actions.find((action) => action.kind === "inject")?.at ?? 0,
    withinS: Number(verdict?.note.match(/within (\d+) s/)?.[1] ?? 0),
    detectS: detect === "none" ? null : Number(detect),
    failed: Number(recorded(run, "derived", "failed_after_inject")),
    success: Number(recorded(run, "derived", "success_after_inject")),
    verdict: (verdict?.value ?? "fail") as Verdict,
  };
}

const cache = new Map<RunId, ExperimentRun>();
export function experimentOf(run: RunId): ExperimentRun {
  let found = cache.get(run);
  if (!found) {
    found = parse(run);
    cache.set(run, found);
  }
  return found;
}

export interface Frame {
  /** Seconds from the load start. */
  readonly t: number;
  readonly spans: readonly AlertSpan[];
  readonly firing: boolean;
  readonly pending: boolean;
  readonly last: { readonly at: number; readonly kind: ActionKind | "pending" | "firing" } | null;
  /** Requests failed so far after the injection. */
  readonly failed: number;
}

/** The run as it stood `t` seconds after the load started. */
export function frameAt(run: ExperimentRun, t: number): Frame {
  const spans = run.alertSpans
    .filter((span) => span.from < t)
    .map((span) => ({ ...span, to: Math.min(span.to, t) }));
  const current = spans.find((span) => span.to >= t && t < run.seconds) ?? null;
  const events = [
    ...run.actions.filter((action) => action.at <= t),
    ...run.alertSpans
      .filter((span) => span.from <= t)
      .map((span) => ({ at: span.from, kind: span.state })),
  ].sort((a, b) => a.at - b.at);
  const failed = run.failedPerSecond
    .slice(Math.floor(run.injectAt), Math.max(Math.floor(run.injectAt), Math.floor(t)))
    .reduce((sum, value) => sum + value, 0);
  return {
    t,
    spans,
    firing: current?.state === "firing",
    pending: current?.state === "pending",
    last: events.at(-1) ?? null,
    failed,
  };
}

export const THUMB = {
  runs: ["gd/burst", "gd/rerun"] as const satisfies readonly RunId[],
  /** Recorded seconds per animation second. */
  secondsPerSecond: 30,
  periodMs: 8_000,
  stillAtMs: 6_500,
} as const;

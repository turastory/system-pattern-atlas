import {
  STANDING,
  STEPS,
  type Step,
  type Strategy,
} from "@/snippets/disaster-recovery-strategies/recoveryRunbook";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the four recorded strategies side by side.
 * - Start: region-a serves; each strategy keeps a different part of region-b running.
 * - Event: region-a is lost at 0 s.
 * - Notice: backup and restore loses the writes since its last backup (amber), the others lose
 *   none; in active/active region-b's readers never stop.
 */

/**
 * Every scene replays a recorded run (research/verify/disaster-recovery-strategies, copied to
 * evidence/verify/disaster-recovery-strategies/results.tsv): PostgreSQL 17.12 and a small Node
 * app server per "Region", emulated on one host. The database link between region-a and region-b
 * has 40 ms of delay each way; no cloud provider is involved, so starting or restoring anything
 * takes far less time than it would in a cloud. region-a is lost at 0 ms (cut off the network,
 * then killed). The recovery steps are recoveryRunbook.ts.
 */

/**
 * [sent ms, op (0 write, 1 read), region (0 a, 1 b), ok (1) or failed (0), latency ms,
 * lost (1: acknowledged before the loss, missing after recovery), client (1-4 writers, 5-6 readers)].
 */
export type RecordedRequest = readonly [number, 0 | 1, 0 | 1, 0 | 1, number, 0 | 1, number];

export interface RecordedSummary {
  readonly ackedBeforeKill: number;
  readonly lostWrites: number;
  readonly rtoMs: number;
  readonly rpoMs: number;
  readonly commitMedianMs: number;
}

export interface RecordedCase {
  readonly case: string;
  readonly config: readonly string[];
  /** [ms, name, note]: kill, probe-miss, detected, step:<name> (note: when it ended), recovered. */
  readonly events: readonly (readonly [number, string, string])[];
  /** [started ms, took ms] of each scheduled pg_basebackup. */
  readonly backups: readonly (readonly [number, number])[];
  readonly requests: readonly RecordedRequest[];
  readonly summary: RecordedSummary;
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly version: string;
  readonly cases: readonly RecordedCase[];
}

export const STRATEGIES: readonly Strategy[] = [
  "backup-restore",
  "pilot-light",
  "warm-standby",
  "active-active",
];

export function caseOf(data: RecordedData, id: Strategy): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isWrite = (r: RecordedRequest) => r[1] === 0;
export const isOk = (r: RecordedRequest) => r[3] === 1;
export const isLost = (r: RecordedRequest) => r[5] === 1;

export const eventAt = (rc: RecordedCase, name: string): number | null =>
  rc.events.find((event) => event[1].startsWith(name))?.[0] ?? null;

export interface StepSpan {
  readonly step: Step;
  readonly from: number;
  readonly to: number;
}

/** The recovery steps as recorded, in the order they ran. */
export function stepSpans(rc: RecordedCase): StepSpan[] {
  return rc.events
    .filter((event) => event[1].startsWith("step:"))
    .map((event) => ({ step: event[1].slice(5) as Step, from: event[0], to: Number(event[2]) }));
}

/** The step running at `at`, "detect" between the loss and detection, or null. */
export function phaseAt(rc: RecordedCase, at: number): Step | "detect" | "done" | null {
  if (at < 0) return null;
  const detected = eventAt(rc, "detected") ?? Infinity;
  if (at < detected) return "detect";
  return stepSpans(rc).find((span) => at >= span.from && at < span.to)?.step ?? "done";
}

/** When a client of `op` first got through after the loss, or null. */
export function firstOkAfterLoss(rc: RecordedCase, op: 0 | 1, client?: number): number | null {
  const first = rc.requests.find(
    (r) => r[1] === op && r[0] > 0 && isOk(r) && (client === undefined || r[6] === client),
  );
  return first ? first[0] + first[4] : null;
}

/** Failed requests of one client after the loss. */
export const failedAfterLoss = (rc: RecordedCase, client: number) =>
  rc.requests.filter((r) => r[6] === client && r[0] >= 0 && !isOk(r)).length;

/** Median latency of a client's successful requests sent in [from, to). */
export function medianMs(rc: RecordedCase, client: number, from: number, to: number): number {
  const sorted = rc.requests
    .filter((r) => r[6] === client && isOk(r) && r[0] >= from && r[0] < to)
    .map((r) => r[4])
    .toSorted((x, y) => x - y);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

export const lostWrites = (rc: RecordedCase) => rc.requests.filter(isLost).length;

/** The steps recoveryRunbook.ts runs for a strategy match what the recording shows. */
export const runsItsRunbook = (rc: RecordedCase, strategy: Strategy) =>
  stepSpans(rc)
    .map((span) => span.step)
    .join(",") === STEPS[strategy].join(",");

/* ---------- Scenes ---------- */

export type SceneId = Strategy | "compare";
export const SCENE_IDS: readonly SceneId[] = [...STRATEGIES, "compare"];

/** The client in region-b whose reads the active/active scene follows. */
export const READER_B = 6;
/** A writer homed in region-b in active/active (writes cross to region-a: write global). */
export const WRITER_B = 2;

export type Outcome =
  "restored-with-loss" | "switched-on" | "promoted" | "reads-kept" | "steps-compared";

export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  if (scene === "compare") {
    const steps = STRATEGIES.map((id) => stepSpans(caseOf(data, id)).length);
    return steps.join(",") === "3,3,2,2" ? "steps-compared" : "unexpected";
  }
  const rc = caseOf(data, scene);
  if (!runsItsRunbook(rc, scene)) return "unexpected";
  switch (scene) {
    case "backup-restore":
      return lostWrites(rc) > 0 && !STANDING[scene].dataLive ? "restored-with-loss" : "unexpected";
    case "pilot-light":
      return lostWrites(rc) === 0 && !STANDING[scene].appRunning ? "switched-on" : "unexpected";
    case "warm-standby":
      return lostWrites(rc) === 0 && STANDING[scene].appRunning ? "promoted" : "unexpected";
    case "active-active":
      return failedAfterLoss(rc, READER_B) === 0 && medianMs(rc, WRITER_B, -5_000, 0) > 80
        ? "reads-kept"
        : "unexpected";
  }
}

/** The card loops all four recorded cases at this pace. */
export const THUMBNAIL_SCENARIO = {
  from: -3_000,
  to: 3_000,
  slow: 0.9,
  hold: 1_600,
} as const;

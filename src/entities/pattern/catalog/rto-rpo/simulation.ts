import { measure, type Measured } from "@/snippets/rto-rpo/recoveryObjectives";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded backup case.
 * - Start: writers insert 100 rows a second into region-a; a full backup ran 7 s before the end.
 * - Event: region-a is lost at 0 s; writes fail until the backup is restored in region-b.
 * - Notice: the writes since the backup turn amber (lost: RPO) and the red gap after 0 s is the
 *   downtime (RTO).
 */

/**
 * Every scene replays a recorded run (research/verify/rto-rpo, copied to
 * evidence/verify/rto-rpo/results.tsv): PostgreSQL 17.12 in Docker on one host, with two
 * "Regions" emulated as containers whose database link has 40 ms of delay each way. No cloud
 * provider is involved. region-a is lost at 0 ms (cut off the network, then killed); times are ms
 * after that.
 */

/**
 * [sent ms, op (0 write, 1 read), region (0 a, 1 b), ok (1) or failed (0), latency ms,
 * lost (1: acknowledged before the loss, missing after recovery), client number].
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

export type CaseId = "backup" | "archive" | "async" | "sync";
export const CASE_IDS: readonly CaseId[] = ["backup", "archive", "async", "sync"];

export function caseOf(data: RecordedData, id: CaseId): RecordedCase {
  const found = data.cases.find((item) => item.case === id);
  if (!found) throw new Error(`no recorded case ${id}`);
  return found;
}

export const isWrite = (request: RecordedRequest) => request[1] === 0;
export const isOk = (request: RecordedRequest) => request[3] === 1;
export const isLost = (request: RecordedRequest) => request[5] === 1;

/** When an event whose name starts with `name` happened, or null. */
export const eventAt = (rc: RecordedCase, name: string): number | null =>
  rc.events.find((event) => event[1].startsWith(name))?.[0] ?? null;

/** When the recovery step `step` finished (its note), or null. */
export function stepEndedAt(rc: RecordedCase, step: string): number | null {
  const found = rc.events.find((event) => event[1] === `step:${step}`);
  return found ? Number(found[2]) : null;
}

/** The last backup that finished before the loss: [started ms, took ms], or null. */
export const lastBackup = (rc: RecordedCase) =>
  rc.backups.findLast((backup) => backup[0] + backup[1] <= 0) ?? null;

/** When the first write sent after the loss was acknowledged, or null. */
export function servingAgainAt(rc: RecordedCase): number | null {
  const first = rc.requests.find((r) => isWrite(r) && r[0] > 0 && isOk(r));
  return first ? first[0] + first[4] : null;
}

/** Writes acknowledged in the recorded window before the loss, and the lost ones among them. */
export function writesBeforeLoss(rc: RecordedCase) {
  const acked = rc.requests.filter((r) => isWrite(r) && isOk(r) && r[0] + r[4] <= 0);
  return { acked: acked.length, lost: acked.filter(isLost).length };
}

/** Median latency of acknowledged writes sent in [from, to). */
export function medianCommitMs(rc: RecordedCase, from: number, to: number): number {
  const sorted = rc.requests
    .filter((r) => isWrite(r) && isOk(r) && r[0] >= from && r[0] < to)
    .map((r) => r[4])
    .toSorted((x, y) => x - y);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

/**
 * RTO and RPO through the entry's TypeScript code (recoveryObjectives.ts), from the recorded
 * requests: acknowledged writes, which of them the recovered database lacks, and the first write
 * acknowledged again.
 */
export function modelMeasure(rc: RecordedCase): Measured {
  const acked = rc.requests
    .filter((r) => isWrite(r) && isOk(r))
    .map((r, index) => ({ id: index, ackedAt: r[0] + r[4], lost: isLost(r) }));
  return measure({
    failedAt: 0,
    servingAgainAt: servingAgainAt(rc),
    acked,
    recovered: new Set(acked.filter((write) => !write.lost).map((write) => write.id)),
  });
}

/* ---------- Scenes ---------- */

export type SceneId = "rto" | "rpo" | "archive" | "async" | "sync" | "compare";
export const SCENE_IDS: readonly SceneId[] = ["rto", "rpo", "archive", "async", "sync", "compare"];

export const SCENE_CASE: Record<Exclude<SceneId, "compare">, CaseId> = {
  rto: "backup",
  rpo: "backup",
  archive: "archive",
  async: "async",
  sync: "sync",
};

export type Outcome =
  | "downtime"
  | "lost-since-backup"
  | "lost-since-archive"
  | "lost-in-flight"
  | "nothing-lost"
  | "ranked";

/** How each scene ends, as its chapter tells it, checked against the recorded runs. */
export function outcomeOf(data: RecordedData, scene: SceneId): Outcome | "unexpected" {
  switch (scene) {
    case "rto": {
      const rc = caseOf(data, "backup");
      const back = servingAgainAt(rc);
      const restored = stepEndedAt(rc, "restore-data");
      return back !== null && restored !== null && back >= restored ? "downtime" : "unexpected";
    }
    case "rpo": {
      const rc = caseOf(data, "backup");
      const backup = lastBackup(rc);
      const lost = rc.requests.filter(isLost);
      return backup !== null &&
        lost.length > 0 &&
        lost.every((r) => r[0] >= backup[0]) &&
        modelMeasure(rc).rpoMs > 5_000
        ? "lost-since-backup"
        : "unexpected";
    }
    case "archive": {
      const rc = caseOf(data, "archive");
      const rpo = modelMeasure(rc).rpoMs;
      return rpo > 0 && rpo < modelMeasure(caseOf(data, "backup")).rpoMs / 2
        ? "lost-since-archive"
        : "unexpected";
    }
    case "async": {
      const m = modelMeasure(caseOf(data, "async"));
      return m.lostWrites > 0 && m.rpoMs < 1_000 ? "lost-in-flight" : "unexpected";
    }
    case "sync": {
      const rc = caseOf(data, "sync");
      return modelMeasure(rc).lostWrites === 0 &&
        medianCommitMs(rc, -5_000, 0) > 10 * medianCommitMs(caseOf(data, "async"), -5_000, 0)
        ? "nothing-lost"
        : "unexpected";
    }
    case "compare": {
      const rpos = CASE_IDS.map((id) => modelMeasure(caseOf(data, id)).rpoMs);
      return rpos.every((rpo, index) => index === 0 || rpo <= (rpos[index - 1] ?? 0))
        ? "ranked"
        : "unexpected";
    }
  }
}

/** The card loops the recorded backup case at this pace. */
export const THUMBNAIL_SCENARIO = {
  case: "backup",
  from: -9_000,
  to: 3_000,
  slow: 0.45,
  hold: 1_600,
} as const satisfies { case: CaseId; from: number; to: number; slow: number; hold: number };

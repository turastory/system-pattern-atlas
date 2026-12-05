/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the recorded hot standby failover on PostgreSQL 17.
 * - Start: the app writes to the primary; a monitor probes it every 500 ms.
 * - Event: the primary is killed; three probes miss, the monitor promotes the standby.
 * - Notice: writes stop for about a second, then go to the promoted standby.
 */

/**
 * Every active-passive scene replays a recorded run (research/verify/active-passive, copied to
 * evidence/verify/active-passive/results.tsv): one failover each for a cold, warm and hot
 * standby. This module turns those rows into scene state; it models nothing itself.
 */

export interface RecordedRow {
  readonly case: string;
  readonly step: string;
  readonly tMs: number | null;
  readonly node: string;
  readonly result: string;
  readonly value: string;
  readonly note: string;
}

export interface RecordedData {
  readonly date: string;
  readonly image: string;
  readonly version: string;
  readonly rows: readonly RecordedRow[];
}

export type StandbyKind = "cold" | "warm" | "hot";
export const STANDBY_KINDS: readonly StandbyKind[] = ["cold", "warm", "hot"];

export interface Probe {
  readonly at: number;
  readonly ok: boolean;
}

/** One recorded failover. Times are ms after `docker kill` of the primary returned. */
export interface FailoverRun {
  readonly kind: StandbyKind;
  readonly probes: readonly Probe[];
  readonly detectedAt: number;
  /** pg_promote() returned (warm, hot) or the restored server answered (cold). */
  readonly promotedAt: number;
  /** The first insert acknowledged by the new primary. */
  readonly firstWriteAt: number;
  /** Inserts the old primary acknowledged to the writers. */
  readonly acked: number;
  /** Of those, the ones missing on the new primary. */
  readonly lost: number;
  /** Rows the cold backup held; null for streaming standbys. */
  readonly backupRows: number | null;
  /** docker --cpus of the standby (cold: the restored server). */
  readonly standbyCpus: number;
  /** Inserts per second, 8 connections: on the primary before, on the new primary after. */
  readonly tpsBefore: number;
  readonly tpsAfter: number;
}

export function failoverOf(data: RecordedData, kind: StandbyKind): FailoverRun {
  const rows = data.rows.filter((row) => row.case === kind);
  const find = (step: string, node?: string) => {
    const row = rows.find(
      (item) => item.step === step && (node === undefined || item.node === node),
    );
    if (!row) throw new Error(`${kind} has no ${step} ${node ?? ""}`);
    return row;
  };
  const at = (step: string) => {
    const value = find(step).tMs;
    if (value === null) throw new Error(`${kind} ${step} has no time`);
    return value;
  };
  const writes = rows.filter((row) => row.step === "first-write").map((row) => row.tMs ?? 0);
  const backup = rows.find((row) => row.step === "backup");
  const cpus = find("config", "standby").value;
  return {
    kind,
    probes: rows
      .filter((row) => row.step === "probe")
      .map((row) => ({ at: row.tMs ?? 0, ok: row.result === "ok" })),
    detectedAt: at("detected"),
    promotedAt: at(kind === "cold" ? "restored" : "promoted"),
    firstWriteAt: Math.min(...writes),
    acked: Number(find("acked-on-primary").value),
    lost: Number(find("lost").value),
    backupRows: backup ? Number(backup.value) : null,
    standbyCpus: cpus === "" ? 1 : Number(cpus),
    tpsBefore: Number(find("tps", "primary").value),
    tpsAfter: Number(find("tps", "standby").value),
  };
}

/* ---------- Timeline scenes ---------- */

/** Timeline scenes show recorded ms from TIMELINE_FROM to a little past the first write. */
export const TIMELINE_FROM = -700;
export const TIMELINE_TAIL = 400;
/** Timeline scenes play recorded time this many times slower. */
export const TIMELINE_SLOW = 4;

export const timelineEnd = (run: FailoverRun): number => run.firstWriteAt + TIMELINE_TAIL;

export type TimelineStep = "steady" | "killed" | "suspect" | "detected" | "promoted" | "writing";

export interface TimelineState {
  readonly step: TimelineStep;
  readonly probes: readonly Probe[];
  readonly misses: number;
  readonly primaryDown: boolean;
  readonly detected: boolean;
  readonly promoted: boolean;
  /** Writes reach the new primary. */
  readonly writing: boolean;
}

export function timelineAt(run: FailoverRun, ms: number): TimelineState {
  const probes = run.probes.filter((probe) => probe.at <= ms);
  const misses = probes.filter((probe) => !probe.ok && probe.at >= 0).length;
  const primaryDown = ms >= 0;
  const detected = ms >= run.detectedAt;
  const promoted = ms >= run.promotedAt;
  const writing = ms >= run.firstWriteAt;
  const step: TimelineStep = writing
    ? "writing"
    : promoted
      ? "promoted"
      : detected
        ? "detected"
        : misses > 0
          ? "suspect"
          : primaryDown
            ? "killed"
            : "steady";
  return { step, probes, misses, primaryDown, detected, promoted, writing };
}

/* ---------- Scenes ---------- */

export type SceneId = "cold" | "detect" | "promote" | "loss" | "capacity";
export const SCENE_IDS: readonly SceneId[] = ["cold", "detect", "promote", "loss", "capacity"];

/** The recorded case a timeline scene replays. */
export const TIMELINE_KIND: Readonly<Record<"cold" | "detect" | "promote", StandbyKind>> = {
  cold: "cold",
  detect: "hot",
  promote: "hot",
};

/** Bar scenes (loss, capacity) grow their bars over this many scene ms. */
export const BAR_SCENE_MS = 4_000;

/** How each scene ends, as its chapter tells it. */
export type Outcome =
  "lost-since-backup" | "detected" | "took-over" | "only-cold-lost" | "short-capacity";

export function outcomeOf(data: RecordedData, scene: SceneId): Outcome {
  switch (scene) {
    case "cold":
      return failoverOf(data, "cold").lost > 0 ? "lost-since-backup" : "took-over";
    case "detect":
      return "detected";
    case "promote":
      return "took-over";
    case "loss":
      return STANDBY_KINDS.every((kind) => failoverOf(data, kind).lost > 0 === (kind === "cold"))
        ? "only-cold-lost"
        : "lost-since-backup";
    case "capacity": {
      const warm = failoverOf(data, "warm");
      return warm.tpsAfter < warm.tpsBefore ? "short-capacity" : "took-over";
    }
  }
}

/** The card loops the hot standby failover at this pace. */
export const THUMBNAIL_SCENARIO = {
  kind: "hot",
  slow: 3,
  hold: 1_400,
} as const satisfies { kind: StandbyKind; slow: number; hold: number };

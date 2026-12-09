import { createRng } from "@/shared/sim/rng";
import { check, Cluster, type Mode, type Op, type Report } from "@/snippets/cap-theorem/capCounter";

/*
 * Thumbnail scenario (one loop of about 7 s):
 * - Start: three replicas r1, r2, r3 of one counter, connected; a dashed line then cuts r3 off.
 * - Event: r1 takes an increment, then a client asks r3 for the value. In the first half of the
 *   loop r3 is CP and doesn't answer (amber); in the second half it is AP and answers the old
 *   value (red).
 * - Notice: during the partition r3 can only be unavailable or out of date.
 */

/** The lab's workload, the same as research/verify/cap-theorem/lab (Base in lab.go). */
export const LAB = {
  replicas: 3,
  ticks: 300,
  partitionFrom: 100,
  partitionUntil: 200,
  minority: 2,
  incShare: 0.5,
  seed: 1,
} as const;

export interface Side {
  readonly requests: number;
  readonly answered: number;
  readonly staleReads: number;
}

export interface LabResult {
  readonly report: Report;
  readonly final: number;
  /** Requests to the cut-off replica during the partition. */
  readonly minority: Side;
  /** Requests to the other replicas during the partition. */
  readonly majority: Side;
}

/**
 * Replays the lab's workload with the TypeScript snippet: one request per tick to a replica
 * picked by mulberry32 (seed 1), an increment or a read, and r3 cut off for ticks 100 to 199.
 * recordedRuns.test.ts checks that it gives the numbers the Go lab recorded.
 */
export function runLab(mode: Mode, partition: boolean): LabResult {
  const cluster = new Cluster(LAB.replicas, mode);
  const rng = createRng(LAB.seed);
  const history: Op[] = [];
  const minority = { requests: 0, answered: 0, staleReads: 0 };
  const majority = { requests: 0, answered: 0, staleReads: 0 };
  let acked = 0;
  for (let tick = 0; tick < LAB.ticks; tick += 1) {
    if (partition && tick === LAB.partitionFrom) {
      const rest = Array.from({ length: LAB.replicas }, (_, r) => r).filter(
        (r) => r !== LAB.minority,
      );
      cluster.partition(rest, [LAB.minority]);
    }
    if (partition && tick === LAB.partitionUntil) cluster.heal();
    const replica = Math.floor(rng() * LAB.replicas);
    let op: Op;
    if (rng() < LAB.incShare) {
      op = { kind: "inc", replica, answered: cluster.increment(replica, tick + 1) };
    } else {
      const value = cluster.read(replica);
      op = { kind: "get", replica, answered: value !== undefined, value };
    }
    history.push(op);
    const stale = op.answered && op.kind === "get" && op.value !== acked;
    if (op.answered && op.kind === "inc") acked += 1;
    if (partition && tick >= LAB.partitionFrom && tick < LAB.partitionUntil) {
      const side = replica === LAB.minority ? minority : majority;
      side.requests += 1;
      if (op.answered) side.answered += 1;
      if (stale) side.staleReads += 1;
    }
  }
  const final = cluster.read(0) ?? Number.NaN;
  return { report: check(history, final), final, minority, majority };
}

/* ---------- Story scenes: one short fixed run each, drawn tick by tick ---------- */

export type SceneId = "connected" | "cp" | "lww" | "merge" | "partitionMode";

/** How each scene's replicas behave. partitionMode refuses increments without a majority only. */
const SCENE_MODE: Record<SceneId, { readonly mode: Mode; readonly partition: boolean }> = {
  connected: { mode: "cp", partition: false },
  cp: { mode: "cp", partition: true },
  lww: { mode: "ap-lww", partition: true },
  merge: { mode: "ap-merge", partition: true },
  partitionMode: { mode: "ap-lww", partition: true },
};

/** The requests every scene sends, one per tick: replica index and kind. */
export const SCENE_REQUESTS: readonly { readonly replica: number; readonly kind: Op["kind"] }[] = [
  { replica: 0, kind: "inc" },
  { replica: 2, kind: "get" },
  { replica: 0, kind: "inc" },
  { replica: 2, kind: "get" },
  { replica: 2, kind: "inc" },
  { replica: 1, kind: "get" },
  { replica: 2, kind: "get" },
  { replica: 1, kind: "inc" },
  { replica: 2, kind: "get" },
  { replica: 0, kind: "get" },
];

/** r3 is cut off from the start of tick 2 to the start of tick 8. */
export const SCENE_PARTITION = { from: 2, until: 8 } as const;

export type Outcome = "ok" | "unanswered" | "stale";

export interface SceneOp {
  readonly tick: number;
  readonly replica: number;
  readonly kind: Op["kind"];
  readonly answered: boolean;
  /** What a read returned. */
  readonly value?: number;
  readonly outcome: Outcome;
}

export interface SceneRun {
  readonly id: SceneId;
  readonly partitioned: boolean;
  readonly ops: readonly SceneOp[];
  /** The counter on every replica after the run (after heal when there was a partition). */
  readonly final: number;
  readonly report: Report;
}

function runScene(id: SceneId): SceneRun {
  const { mode, partition } = SCENE_MODE[id];
  const cluster = new Cluster(3, mode);
  const ops: SceneOp[] = [];
  let acked = 0;
  SCENE_REQUESTS.forEach((request, tick) => {
    if (partition && tick === SCENE_PARTITION.from) cluster.partition([0, 1], [2]);
    if (partition && tick === SCENE_PARTITION.until) cluster.heal();
    const { replica, kind } = request;
    if (kind === "inc") {
      const refused = id === "partitionMode" && !cluster.hasMajority(replica);
      const answered = !refused && cluster.increment(replica, tick + 1);
      if (answered) acked += 1;
      ops.push({ tick, replica, kind, answered, outcome: answered ? "ok" : "unanswered" });
      return;
    }
    const value = cluster.read(replica);
    const answered = value !== undefined;
    const outcome: Outcome = !answered ? "unanswered" : value === acked ? "ok" : "stale";
    ops.push({ tick, replica, kind, answered, value, outcome });
  });
  const final = cluster.read(0) ?? Number.NaN;
  return { id, partitioned: partition, ops, final, report: check(ops, final) };
}

export const SCENES: Record<SceneId, SceneRun> = {
  connected: runScene("connected"),
  cp: runScene("cp"),
  lww: runScene("lww"),
  merge: runScene("merge"),
  partitionMode: runScene("partitionMode"),
};

/** Scene loop: one tick every tickMs, then the end frame for holdMs. */
export const SCENE_TIMING = { tickMs: 520, holdMs: 2400 } as const;

export const SCENE_PLAY_MS = SCENE_REQUESTS.length * SCENE_TIMING.tickMs;

/** Ticks shown at `elapsed` ms into the loop: requests with tick < this are drawn. */
export function ticksShown(elapsed: number): number {
  return Math.min(SCENE_REQUESTS.length, Math.floor(elapsed / SCENE_TIMING.tickMs) + 1);
}

/** Counts over the requests shown so far. Lost increments count only once the partition healed. */
export function countsAt(run: SceneRun, shown: number) {
  const ops = run.ops.slice(0, shown);
  const healed = !run.partitioned || shown > SCENE_PARTITION.until;
  const acked = ops.filter((op) => op.kind === "inc" && op.answered).length;
  return {
    requests: ops.length,
    answered: ops.filter((op) => op.answered).length,
    stale: ops.filter((op) => op.outcome === "stale").length,
    lost: healed && shown === run.ops.length ? acked - run.final : 0,
  };
}

/** Thumbnail loop: CP for the first half, AP for the second. */
export const THUMBNAIL = { periodMs: 7200, stillAtMs: 6400, halfMs: 3600 } as const;

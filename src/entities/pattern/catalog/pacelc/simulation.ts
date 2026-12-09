import { createRng } from "@/shared/sim/rng";
import { Store, type Config, type Delay, type Read, type Write } from "@/snippets/pacelc/pacelc";

/*
 * Thumbnail scenario (one loop of about 6 s):
 * - Start: a leader in region A and a replica far away in region C, no partition.
 * - Event: a write commits on the leader and is acknowledged at once; it travels to C, and a
 *   read on C before it arrives returns the old value (red); a read after it returns the new one.
 * - Notice: with no partition at all, the nearby read is fast but can be stale.
 */

/**
 * One-way delays in ms between regions 0 (leader), 1 and 2, the same as research/verify/pacelc/
 * lab (OneWay in lab.go). Constructed values, not measurements of a real network.
 */
export const ONE_WAY = [
  [1, 15, 60],
  [15, 1, 50],
  [60, 50, 1],
] as const;

/** The lab's workload, the same constants as lab.go. */
export const LAB = {
  jitter: 0.2,
  seed: 1,
  durationMs: 20000,
  writeEveryMs: 200,
  readEveryMs: 10,
  readOffsetMs: 3,
  reader: 2,
} as const;

export type RunId =
  "asyncNearest" | "asyncLeader" | "syncAllNearest" | "oneAckNearest" | "oneAckQuorumRead";

/** The configurations the lab recorded, in its order. */
export const CONFIGS: Record<RunId, Config> = {
  asyncNearest: { acks: 0, readFrom: [2] },
  asyncLeader: { acks: 0, readFrom: [0] },
  syncAllNearest: { acks: 2, readFrom: [2] },
  oneAckNearest: { acks: 1, readFrom: [2] },
  oneAckQuorumRead: { acks: 1, readFrom: [2, 1] },
};

const fixed: Delay = (from, to) => ONE_WAY[from]![to]!;

/** Nearest-rank percentile `p` (0 to 100). */
export function percentile(values: readonly number[], p: number): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

export interface LabResult {
  readonly writes: readonly number[];
  readonly reads: readonly number[];
  readonly stale: number;
}

/**
 * Replays the lab's workload with the TypeScript snippet: every delay jittered by up to 20% from
 * mulberry32 (seed 1), a write every 200 ms from the leader's region and a read every 10 ms from
 * region 2, for 20 simulated seconds. recordedRuns.test.ts checks it against the Go lab.
 */
export function runLab(id: RunId): LabResult {
  const rng = createRng(LAB.seed);
  const jittered: Delay = (from, to) => ONE_WAY[from]![to]! * (1 + LAB.jitter * rng());
  const store = new Store(3, CONFIGS[id], jittered);
  const writes: number[] = [];
  for (let at = 0; at < LAB.durationMs; at += LAB.writeEveryMs) {
    const write = store.write(at);
    writes.push(write.ackedAt - write.invokedAt);
  }
  const reads: number[] = [];
  let stale = 0;
  for (let at = LAB.readOffsetMs; at < LAB.durationMs; at += LAB.readEveryMs) {
    const read = store.read(at, LAB.reader);
    reads.push(read.respondedAt - read.invokedAt);
    if (read.stale) stale += 1;
  }
  return { writes, reads, stale };
}

/* ---------- Story scenes: one short run each with the delays fixed ---------- */

export type SceneId = "replicate" | "asyncNearest" | "asyncLeader" | "syncAllNearest" | "quorum";

const SCENE_CONFIG: Record<SceneId, Config & { readonly reads: boolean }> = {
  replicate: { ...CONFIGS.asyncNearest, reads: false },
  asyncNearest: { ...CONFIGS.asyncNearest, reads: true },
  asyncLeader: { ...CONFIGS.asyncLeader, reads: true },
  syncAllNearest: { ...CONFIGS.syncAllNearest, reads: true },
  quorum: { ...CONFIGS.oneAckQuorumRead, reads: true },
};

/** When the scene's writer and the reader in region 2 send, in ms. */
export const SCENE_WRITES = [0, 150] as const;
export const SCENE_READS = [20, 90, 190, 260] as const;
/** The drawn time window, in ms. */
export const SCENE_END_MS = 390;

export interface SceneRun {
  readonly id: SceneId;
  readonly config: Config;
  readonly writes: readonly Write[];
  readonly reads: readonly Read[];
}

function runScene(id: SceneId): SceneRun {
  const { reads: hasReads, ...config } = SCENE_CONFIG[id];
  const store = new Store(3, config, fixed);
  const writes = SCENE_WRITES.map((at) => store.write(at));
  const reads = hasReads ? SCENE_READS.map((at) => store.read(at, 2)) : [];
  return { id, config, writes, reads };
}

export const SCENES: Record<SceneId, SceneRun> = {
  replicate: runScene("replicate"),
  asyncNearest: runScene("asyncNearest"),
  asyncLeader: runScene("asyncLeader"),
  syncAllNearest: runScene("syncAllNearest"),
  quorum: runScene("quorum"),
};

/** Scene loop: the window plays over playMs, then the end frame holds for holdMs. */
export const SCENE_TIMING = { playMs: 5200, holdMs: 2400 } as const;

/** Run time in ms shown `elapsed` ms into the loop. */
export function runTimeAt(elapsed: number): number {
  return Math.min(SCENE_END_MS, (elapsed / SCENE_TIMING.playMs) * SCENE_END_MS);
}

/** Thumbnail loop. */
export const THUMBNAIL = { periodMs: 6000, stillAtMs: 3800 } as const;

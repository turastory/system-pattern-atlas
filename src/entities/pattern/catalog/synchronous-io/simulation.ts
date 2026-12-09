/**
 * The synchronous-io scenes. The pool scenes replay the snippet's threads.ts model with the
 * recorded options (a model on a virtual clock, not a server); the Go scene draws the recorded
 * thread counts.
 *
 * Thumbnail scenario (THUMB_RUNS):
 * - Two pools of 20 request threads take the same stream of requests with 2 s I/O calls.
 * - In the top pool every thread waits on its I/O, the pool fills and a queue builds up.
 * - In the bottom pool threads are given back during the I/O; at most a few are ever busy.
 */
import {
  RECORDED,
  type ModelRunName,
} from "@/entities/pattern/catalog/synchronous-io/recordedRuns";
import { runPool, type IoMode, type PoolReport } from "@/snippets/synchronous-io/threads";

export type SceneId = "hold" | "exhaust" | "async" | "go" | "limits";

const runs = new Map<ModelRunName, PoolReport>();

/** A recorded model run replayed with threads.ts (computed once, then reused). */
export function storyRun(name: ModelRunName): PoolReport {
  let report = runs.get(name);
  if (!report) {
    const mode: IoMode = name.startsWith("blocking") ? "blocking" : "async";
    const ratePerSec = Number(name.replace(/^\D+/, ""));
    report = runPool({ ...RECORDED.config, mode, ratePerSec });
    runs.set(name, report);
  }
  return report;
}

const THUMB_OPTIONS = {
  threadsMax: 20,
  ratePerSec: 15,
  durationMs: 6_000,
  cpuMs: 5,
  ioMs: 2_000,
  clientTimeoutMs: 10_000,
  seed: 7,
  sampleMs: 100,
} as const;

export const THUMB_THREADS = THUMB_OPTIONS.threadsMax;

export const THUMB_RUNS = {
  blocking: runPool({ ...THUMB_OPTIONS, mode: "blocking" }),
  async: runPool({ ...THUMB_OPTIONS, mode: "async" }),
};

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_200, holdMs: 2_600 } as const;

export const THUMBNAIL_TIMING = {
  playMs: 4_200,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

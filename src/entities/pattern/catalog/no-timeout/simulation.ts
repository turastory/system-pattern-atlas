/**
 * The no-timeout scenes. The pool scenes replay the recorded pool runs with the site snippet's
 * virtual-clock pool (pool.ts), whose counts match the Go runs; the answered calls' length
 * (OK_MS) only sets the drawing, the counts do not depend on it. The open scene draws the
 * recorded 100 callers. The gRPC scene is a fixed timeline of the recorded service config run.
 *
 * Thumbnail scenario (THUMB_POOL):
 * - Five workers take jobs; every fifth job goes to a dependency that never answers.
 * - Each worker that takes such a job waits forever, so the pool loses a worker each time.
 * - The viewer should notice that after five hung calls nothing moves, though most jobs were fine.
 */
import { type PoolRunName, RECORDED } from "@/entities/pattern/catalog/no-timeout/recordedRuns";
import { hangEvery, type PoolReport, runPool } from "@/snippets/no-timeout/pool";

/** Drawing length of an answered call, in virtual ms. */
export const OK_MS = 2;

const { workers, jobs, hangEvery: every, timeoutMs } = RECORDED.config;

/** Replays a recorded pool run with the TypeScript snippet. */
export function replayPool(name: PoolRunName): PoolReport {
  return runPool({
    workers,
    jobs: hangEvery(jobs, every),
    timeoutMs: name === "none" ? 0 : timeoutMs,
    okMs: OK_MS,
  });
}

export const THUMB_POOL: PoolReport = runPool({
  workers: 5,
  jobs: hangEvery(40, 5),
  timeoutMs: 0,
  okMs: 6,
});

export type SceneId = "open" | "pool" | "timeout" | "grpc";

/** The pool scenes' time axis, in virtual ms: the timeout run ends just before it. */
export const POOL_AXIS_MS = 480;
export const THUMB_AXIS_MS = 72;
/** The gRPC scene's axis in ms: the config's 0.5 s timeout sits inside it. */
export const GRPC_AXIS_MS = 800;
export const GRPC_TIMEOUT_MS = 500;

/** Scene loop: time sweeps over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_200, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_800,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

/**
 * Chatty I/O in a fixed-latency network model (the site snippet's chattyCalls.ts): one request per
 * item, one after another or several at once, against items packed into bounded batches. The
 * round trip and server time are chosen parameters, not measurements; the story labels these
 * numbers as a simulation. Local measurements are in recordedRuns.ts.
 *
 * Thumbnail scenario (THUMBNAIL):
 * - Two lanes fetch the same 8 items over the same network.
 * - The top lane sends 8 small requests, each after the previous answer; the bottom lane sends
 *   one request with all 8.
 * - The viewer should notice that the bottom lane is done while the top one is still waiting.
 */
import { type Strategy, type Timeline, timeline } from "@/snippets/chatty-io/chattyCalls";

export type SceneId = "properties" | "loop" | "concurrent" | "batched" | "summary";

/** Every scene's network: a 2 ms round trip and 0.1 ms of server work per item. */
export const NETWORK = { rttMs: 2, serverMsPerItem: 0.1 } as const;

export const ids = (n: number): number[] => Array.from({ length: n }, (_, i) => i + 1);
export const run = (n: number, strategy: Strategy): Timeline => timeline(ids(n), strategy, NETWORK);

export const ONE_BY_ONE = { kind: "one-by-one" } as const satisfies Strategy;

/** Chapter 1: three properties of one user, one call each or one call for all. */
export const PROPERTIES = 3;
/** Chapter 2: the item counts the per-item loop is run with. */
export const LOOP_SIZES = [10, 100, 1000] as const;
/** Chapters 3 and 4: one page of 100 items. */
export const PAGE = 100;
export const MAX_IN_FLIGHT = 10;
export const BATCH_SIZES = [25, 100] as const;

export const THUMBNAIL = { items: 8 } as const;

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;
export const THUMBNAIL_TIMING = {
  playMs: 4_200,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: both lanes done. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

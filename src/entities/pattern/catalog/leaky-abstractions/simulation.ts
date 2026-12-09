/**
 * The law of leaky abstractions shown three ways: a reliable stream over a lossy link (the site
 * snippet's reliableStream.ts, a seeded model), and two local recorded runs (recordedRuns.ts): the
 * same matrix summed in two orders, and the same SQL query with and without its index.
 *
 * Thumbnail scenario (stage.ts GRID):
 * - Two small grids of the same matrix.
 * - The left one fills row by row, the right one column by column, more slowly, at the speeds
 *   the recorded run measured for the largest matrix.
 * - The viewer should notice that the same work, read in another order, takes much longer.
 */
import { createRng } from "@/shared/sim/rng";
import {
  type LinkConfig,
  report,
  sendStream,
  type StreamReport,
  type StreamResult,
} from "@/snippets/leaky-abstractions/reliableStream";

export type SceneId = "stream" | "loss" | "array" | "sql" | "summary";

/** The link of every stream run: 20 ms one way, retransmission timeout from 200 ms. */
export const LINK: Omit<LinkConfig, "lossRate"> = {
  oneWayMs: 20,
  rtoMs: 200,
  maxRtoMs: 60_000,
  maxRetransmits: 6,
};
export const STREAM_MESSAGES = 1000;
export const STREAM_SEED = 1;
export const LOSS_RATES = [0, 0.01, 0.1, 0.2, 1] as const;

/** 1,000 messages over the link at `lossRate`, seed 1. */
export const streamRun = (lossRate: number): StreamResult =>
  sendStream({ ...LINK, lossRate }, STREAM_MESSAGES, createRng(STREAM_SEED));

export const streamReport = (lossRate: number): StreamReport => report(streamRun(lossRate));

/** The first chapter's eight messages at 10% loss (seed 6 loses data and acknowledgements). */
export const SCENE_STREAM = { lossRate: 0.1, messages: 8, seed: 6, axisMs: 700 } as const;
export const sceneStream = (): StreamResult =>
  sendStream(
    { ...LINK, lossRate: SCENE_STREAM.lossRate },
    SCENE_STREAM.messages,
    createRng(SCENE_STREAM.seed),
  );

/** Scene loop: the run plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: both grids full. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

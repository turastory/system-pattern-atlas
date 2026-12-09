/**
 * The end-to-end argument over the recorded runs (recordedRuns.ts): an in-process Go model of a
 * careful file transfer from host A to host B over 4 links and 3 gateways. Links flip bits that a
 * per-hop CRC-32 catches; gateways swap byte pairs between two hop checks, which only the
 * end-to-end SHA-256 check (the site snippet's sendVerified) catches. The scenes replay its numbers.
 *
 * Thumbnail scenario (stage.ts, a fixed timeline):
 * - A packet crosses A, three gateways and B; every hop's CRC check passes.
 * - The middle gateway swaps a byte pair, so the packet arrives changed; B's SHA-256 check fails.
 * - The file is sent again and the second copy passes. The viewer should notice that only the
 *   check at the end saw the damage.
 */
import { RECORDED } from "@/entities/pattern/catalog/end-to-end-principle/recordedRuns";
import { expectedAttempts } from "@/snippets/end-to-end-principle/transfer";

export type SceneId = "hop" | "e2e" | "length" | "both" | "ack";
export type StrategyId = keyof typeof RECORDED.strategies;

export const MODEL = RECORDED.model;
export const STRATEGIES = RECORDED.strategies;
export const SIZES = RECORDED.sizes;
export const LENGTH = RECORDED.length;
export const ACK = RECORDED.ack;
export const HOP_PREDICTED_CORRUPT = RECORDED.hopPredictedCorrupt;

/** Mean whole-file attempts for n packets with the end-to-end check only. */
export const predictedE2e = (n: number): number =>
  expectedAttempts(MODEL.hops * n, MODEL.pLink) * expectedAttempts(MODEL.gateways * n, MODEL.pNode);

/** Mean whole-file attempts for n packets with both checks: hop checks fix the link errors. */
export const predictedBoth = (n: number): number =>
  expectedAttempts(MODEL.gateways * n, MODEL.pNode);

/** Scene loop: marks appear over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 4_800, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 4_200,
  holdMs: 1_800,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the resent copy accepted at B. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

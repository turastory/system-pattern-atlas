/**
 * Requests through k services, from the site snippet's model (chain.ts). The text quotes the
 * recorded runs (recordedRuns.ts: 100,000 requests each, replayed here with the TypeScript
 * snippet); each scene draws one request whose hop fates are scripted so the scene shows its
 * point. Both go through the snippet's `request`.
 *
 * Thumbnail scenario (THUMBNAIL_SCENARIO):
 * - Four services in a row; a request passes from one to the next, each waiting on the next.
 * - The third service fails, so the whole request fails, though the other three were fine.
 * - The viewer should notice that one failed hop fails the request and the chain's success rate
 *   is the product of the hops' (99.6% for four hops at 99.9%).
 */
import {
  type K,
  RECORDED,
  type ShapeName,
} from "@/entities/pattern/catalog/synchronous-chain/recordedRuns";
import { createRng } from "@/shared/sim/rng";
import {
  type Hop,
  type Report,
  request,
  run,
  type Service,
  type Shape,
} from "@/snippets/synchronous-chain/chain";

export const SERVICE: Service = RECORDED.service;

/** Replays a recorded run with the TypeScript snippet. */
export function replay(shape: ShapeName, k: K): Report {
  return run(SERVICE, createRng(RECORDED.seed), shape, k, RECORDED.requests, RECORDED.retryDelayMs);
}

export type SceneId = "one" | "chain" | "tail" | "fanout" | "async";

/** What a scripted hop does. */
export type Fate = "ok" | "slow" | "fail";

/** The request each scene draws: its shape, k and the fate of every hop drawn, in order. */
export const SCRIPTS: Record<
  SceneId | "thumb",
  { shape: Shape; k: number; fates: readonly Fate[] }
> = {
  one: { shape: "chain", k: 1, fates: ["ok"] },
  chain: { shape: "chain", k: 8, fates: ["ok", "ok", "ok", "ok", "ok", "fail", "ok", "ok"] },
  tail: { shape: "chain", k: 8, fates: ["ok", "ok", "slow", "ok", "ok", "ok", "ok", "ok"] },
  fanout: { shape: "fanout", k: 8, fates: ["ok", "ok", "ok", "ok", "slow", "ok", "ok", "ok"] },
  // Entry, broker, then seven consumers; the third fails once and is tried again.
  async: {
    shape: "async",
    k: 8,
    fates: ["ok", "ok", "ok", "ok", "fail", "ok", "ok", "ok", "ok", "ok"],
  },
  thumb: { shape: "chain", k: 4, fates: ["ok", "ok", "fail", "ok"] },
};

/**
 * A generator that answers the snippet's draws from a script: per hop a success draw (0.5
 * succeeds, 0.9999 fails at availability 0.999), a jitter draw from mulberry32, and a slow draw
 * (0.001 is slow at slow rate 0.004, 0.9 is not).
 */
function scripted(fates: readonly Fate[]): () => number {
  const jitter = createRng(5);
  const draws = fates.flatMap((fate) => [
    fate === "fail" ? 0.9999 : 0.5,
    jitter(),
    fate === "slow" ? 0.001 : 0.9,
  ]);
  let next = 0;
  return () => draws[next++] ?? 0.5;
}

export interface SceneRequest {
  readonly shape: Shape;
  readonly k: number;
  readonly ok: boolean;
  readonly ms: number;
  readonly lagMs: number;
  readonly retries: number;
  readonly hops: readonly Hop[];
}

/** The request a scene draws, run through the snippet's `request`. */
export function sceneRequest(id: SceneId | "thumb"): SceneRequest {
  const { shape, k, fates } = SCRIPTS[id];
  const r = request(SERVICE, scripted(fates), shape, k, RECORDED.retryDelayMs);
  return { shape, k, ...r };
}

/** Success rate of a recorded run, as a share. */
export const successRate = (shape: ShapeName, k: K): number =>
  RECORDED.runs[shape][k].ok / RECORDED.requests;

/** Scene loop: the request plays over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 5_000, holdMs: 2_800 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_000,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: the end frame. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

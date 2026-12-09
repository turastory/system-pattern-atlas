/**
 * The robustness principle over the recorded runs (recordedRuns.ts): an in-process Go model in
 * which senders write HTTP field sections with seeded mistakes and receivers read them with the
 * site snippet's Parse (headers.go mirrors headers.ts). The scenes replay its numbers.
 *
 * Thumbnail scenario (stage.ts THUMB):
 * - A plot of senders shipping with a mistake, over 30 generations of new implementations.
 * - Where every starting receiver is lenient the line climbs to 75 of 320; where every one is
 *   strict it stays at 0.
 * - The viewer should notice that tolerance, not the senders, decides how many mistakes survive.
 */
import { RECORDED, type WorldId } from "@/entities/pattern/catalog/postels-law/recordedRuns";
import { MISTAKES, type Mistake } from "@/snippets/postels-law/headers";

export type SceneId = "corpus" | "decay" | "tighten" | "split" | "strict-share";

export const CORPUS = RECORDED.corpus;
export const WORLD = RECORDED.world;
export const WORLDS = RECORDED.worlds;
export const GENERATIONS = WORLD.generations;

export { MISTAKES, type Mistake };

/** Content-Length values the lab's sender with the conflicting-length mistake writes. */
export const SPLIT_EXAMPLE = { first: 120, last: 360 } as const;

/** Share as a percent with one decimal: 0.234 becomes "23.4". */
export const percent = (share: number): string => (share * 100).toFixed(1);

/** Senders the strict receiver rejects at the end of the lenient world. */
export const rejectedAtEnd = (id: WorldId): number =>
  Math.round(WORLDS[id].breakage * WORLDS[id].senders);

/** Scene loop: marks appear over `playMs`, then the end holds. */
export const SCENE_TIMING = { playMs: 4_600, holdMs: 2_600 } as const;

export const THUMBNAIL_SCENARIO = {
  playMs: 3_600,
  holdMs: 2_200,
  get periodMs() {
    return this.playMs + this.holdMs;
  },
  /** Reduced motion: both lines drawn in full. */
  get stillAtMs() {
    return this.playMs + 100;
  },
};

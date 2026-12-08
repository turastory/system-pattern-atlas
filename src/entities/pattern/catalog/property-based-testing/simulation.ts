/*
 * The scenes replay the recorded runs (recordedRuns.ts): example tests passing on a buggy
 * run-length decoder and cents split, fast-check sweeping seeds 1 to 100 with three generators,
 * shrinking the failures, and the seed that replays one. Nothing here is random; the helpers below
 * map a share of the loop to how far a run has got.
 *
 * Thumbnail scenario (THUMBNAIL): generated inputs flow into decode(encode(x)) and come out green;
 * one comes out red, a long string of runs. It then shrinks, step by step, to "aaaaaaaaaa". The
 * viewer should notice that the tool both finds the failing input and cuts it down to the smallest.
 */
import { RECORDED } from "@/entities/pattern/catalog/property-based-testing/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_200 } as const;

export type SceneId = "examples" | "plain" | "runs" | "shrink" | "seed";
export type Generator = "plain" | "medium" | "runs";

const SEEDS = RECORDED.roundtrip.seeds;

/** Whether seed `seed` (1 to 100) found the decoder bug with `generator`. */
export function seedFailed(generator: Generator, seed: number): boolean {
  if (generator === "plain") return RECORDED.roundtrip.plain.failedSeeds > 0;
  if (generator === "runs") return RECORDED.roundtrip.runs.failedSeeds === SEEDS;
  return (RECORDED.roundtrip.medium.seedsThatFailed as readonly number[]).includes(seed);
}

/** Seeds swept by `share` (0 to 1) of the loop, and how many of them failed. */
export function sweptBy(
  generator: Generator,
  share: number,
): { readonly swept: number; readonly failed: number } {
  const swept = Math.max(0, Math.min(SEEDS, Math.floor(share * SEEDS)));
  let failed = 0;
  for (let seed = 1; seed <= swept; seed += 1) if (seedFailed(generator, seed)) failed += 1;
  return { swept, failed };
}

/**
 * Length of the counterexample shown at `share` of the shrinking: the raw input until `start`,
 * then shorter until it reaches the shrunk one at `end`. Only the two ends are recorded; the
 * steps between are drawn, not measured.
 */
export function shownLength(share: number, start = 0.2, end = 0.7): number {
  const raw = RECORDED.roundtrip.runs.firstRaw.length;
  const shrunk = RECORDED.roundtrip.runs.firstShrunk.length;
  if (share <= start) return raw;
  if (share >= end) return shrunk;
  const steps = RECORDED.roundtrip.runs.firstShrinks;
  const step = Math.floor(((share - start) / (end - start)) * steps);
  return Math.round(raw - ((raw - shrunk) * step) / steps);
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { roundtrip, split, quick, rapidRuns, replay, unpinned } = RECORDED;
  switch (scene) {
    case "examples":
      return ok(RECORDED.examples.pass === RECORDED.examples.tests);
    case "plain":
      return ok(
        sweptBy("plain", 1).failed === roundtrip.plain.failedSeeds &&
          sweptBy("medium", 1).failed === roundtrip.medium.failedSeeds &&
          roundtrip.medium.failedSeeds < SEEDS / 2,
      );
    case "runs":
      return ok(
        sweptBy("runs", 1).failed === SEEDS &&
          roundtrip.runs.runsToFailMedian === 1 &&
          quick.runs.failedSeeds > quick.plain.failedSeeds,
      );
    case "shrink":
      return ok(
        shownLength(1) === roundtrip.runs.firstShrunk.length &&
          shownLength(0) === roundtrip.runs.firstRaw.length &&
          rapidRuns.failedSeeds === rapidRuns.seeds &&
          split.shrunkToOneInTwo < split.failedSeeds,
      );
    case "seed":
      return ok(replay.numRuns === 1 && unpinned.distinctSeeds === unpinned.runs);
  }
}

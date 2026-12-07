/*
 * The scenes replay the recorded runs (recordedRuns.ts): the types a client needs for every
 * combination of features with and without decorators, what changes with the order of the
 * layers, and what each layer costs in the benchmark. Nothing here is random.
 *
 * Thumbnail scenario (THUMBNAIL): on the left, type cells for every combination of features
 * fill a grid, 7 for three features and then 15 once a fourth arrives. On the right, the same
 * four features as rings around one client, one ring per feature. The viewer should notice that
 * combinations multiply while decorators only add one layer per feature.
 */
import { RECORDED, type Feature } from "@/entities/pattern/catalog/decorator/recordedRuns";

const TITLE: Record<Feature, string> = {
  log: "Log",
  metrics: "Metrics",
  retry: "Retry",
  auth: "Auth",
};

/**
 * The type names of the one-type-per-combination variant, in the order the lab's generator
 * (research/verify/decorator/lab/tools/gen) writes them: every non-empty subset, outer to inner.
 */
export function comboTypes(features: readonly Feature[]): string[] {
  const names: string[] = [];
  for (let mask = 1; mask < 1 << features.length; mask++)
    names.push(
      features
        .filter((_, index) => (mask & (1 << index)) !== 0)
        .map((feature) => TITLE[feature])
        .join(""),
    );
  return names;
}

/** The decorators in the lab's chain, outer to inner, as the scenes draw them. */
export const LAYERS = ["Logging", "Metrics", "Retry", "Auth"] as const;

/** One attempt on the timeout scene's time axis (ms from the start of the call). */
export interface Attempt {
  readonly start: number;
  readonly end: number;
  readonly result: "deadline" | "timeout" | "ok";
}

/**
 * The attempts of one call with Timeout(100ms) and Retry(3) against a backend whose first two
 * attempts hang. The lab recorded the attempts and the total time; the split per attempt follows
 * from the 100 ms budget, and the last attempt takes the rest of the measured total.
 */
export function attemptsOf(order: "timeoutOutside" | "retryOutside"): Attempt[] {
  const run = RECORDED.order.retryTimeout[order];
  if (order === "timeoutOutside") return [{ start: 0, end: run.medianMs, result: "deadline" }];
  return [
    { start: 0, end: 100, result: "timeout" },
    { start: 100, end: 200, result: "timeout" },
    { start: 200, end: run.medianMs, result: "ok" },
  ];
}

/** Extra time per pass-through layer: (8 layers - 0 layers) / 8, from the benchmark medians. */
export function nsPerLayer(): number {
  const { layers } = RECORDED.bench;
  const first = layers[0];
  const last = layers.at(-1);
  if (!first || !last) return 0;
  return Math.round(((last.ns - first.ns) / (last.layers - first.layers)) * 100) / 100;
}

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_000 } as const;

export type SceneId = "combo" | "explode" | "wrap" | "order" | "timeout" | "bench";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { combo, chain, order, bench } = RECORDED;
  switch (scene) {
    case "combo":
      return ok(comboTypes(combo.n3.features).length === combo.n3.types);
    case "explode":
      return ok(
        comboTypes(combo.n4.features).length === combo.n4.types &&
          combo.n4.types === 2 * combo.n3.types + 1,
      );
    case "wrap":
      return ok(chain.types === combo.n4.features.length + 1 && chain.types < combo.n4.types);
    case "order":
      return ok(
        order.logAuth.loggingOutside === 0 &&
          order.logAuth.loggingInside === order.calls &&
          order.metricsRetry.outside.counted === order.calls &&
          order.metricsRetry.inside.counted === order.metricsRetry.inside.attempts,
      );
    case "timeout":
      return ok(
        order.retryTimeout.timeoutOutside.attempts === 1 &&
          order.retryTimeout.retryOutside.attempts === 3 &&
          order.retryTimeout.retryOutside.outcome === "status_200",
      );
    case "bench":
      return ok(nsPerLayer() < 1 && bench.stack.ns > 100 * nsPerLayer() && bench.stack.allocs > 0);
  }
}

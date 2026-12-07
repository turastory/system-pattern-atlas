/*
 * The scenes replay the recorded runs (recordedRuns.ts): what a service pays at startup with the
 * report store built eagerly or behind a virtual proxy, how often a caching proxy answers a fixed
 * request mix, what a protection proxy lets through, and the deletes it never sees. Nothing here
 * is random.
 *
 * Thumbnail scenario (THUMBNAIL): a client, a proxy and a dashed outline where the real store
 * will be. The first request passes the proxy and the store appears (built on first use). The
 * next requests turn back at the proxy (answered from its cache), and one is refused there. The
 * viewer should notice that the proxy decides whether and when a call reaches the real object.
 */
import { RECORDED } from "@/entities/pattern/catalog/proxy/recordedRuns";

const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

/** Milliseconds as the story writes them: one decimal, or three below 0.1 ms. */
export function ms(value: number): number {
  return value < 0.1 ? round(value, 3) : round(value, 1);
}

/** Share of the replayed requests the cache answered, in percent with one decimal. */
export function hitRate(row: { readonly hits: number }): number {
  return round((row.hits / RECORDED.cache.requests) * 100, 1);
}

/** Extra time per call through a proxy over a direct call (ns), from the benchmark medians. */
export function overheadNs(kind: "lazy" | "guard" | "cachingHit"): number {
  return round(RECORDED.bench[kind] - RECORDED.bench.direct, 2);
}

export const THUMBNAIL = { periodMs: 7_000, stillAtMs: 6_200 } as const;

export type SceneId = "eager" | "virtual" | "cache" | "guard" | "bypass" | "compare";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { startup, cache, guard } = RECORDED;
  switch (scene) {
    case "eager":
      return ok(startup.eager.constructMs > 10 && startup.eager.heapMb > 10);
    case "virtual":
      return ok(
        startup.lazy.constructMs < 0.1 &&
          startup.lazy.heapMb === 0 &&
          startup.lazy.firstGetMs > 10 &&
          startup.lazy.heapAfterFirstMb === startup.eager.heapMb,
      );
    case "cache": {
      const rates = cache.rows.map(hitRate);
      const times = cache.rows.map((row) => row.usPerRequest);
      return ok(
        rates.every((rate, index) => index === 0 || rate > (rates[index - 1] ?? 0)) &&
          times.every((time, index) => index === 0 || time < (times[index - 1] ?? 0)),
      );
    }
    case "guard":
      return ok(guard.denied === 3 && guard.auditedDeletes + guard.auditedPurges === 3);
    case "bypass":
      return ok(guard.storeDeletes - guard.auditedDeletes === guard.unauditedDeletes);
    case "compare":
      return ok(true);
  }
}

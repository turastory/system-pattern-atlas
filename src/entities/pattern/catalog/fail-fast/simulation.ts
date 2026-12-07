/*
 * The scenes replay the recorded runs (recordedRuns.ts): the shop started with a bad webhook URL
 * with and without a start-up check, the bad discount rate travelling through the order layers,
 * errcheck on the package that drops errors, and the optional exporter going away. Nothing here
 * is random; the helpers below map a share of the loop to how far a run has got.
 *
 * Thumbnail scenario (THUMBNAIL): two copies of the same service get the same bad setting. The
 * top one starts, answers requests and, partway through, hits a red failure on a refund. The
 * bottom one checks its settings, stops with exit 1 before any request, and shows the variable
 * name. The viewer should notice that the bottom failure comes first and names its cause.
 */
import { RECORDED } from "@/entities/pattern/catalog/fail-fast/recordedRuns";

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_200 } as const;

export type SceneId = "lazy" | "startup" | "propagate" | "guard" | "errcheck" | "optional";

/** Requests the lazy run has answered at `share` (0 to 1) of the trace, and how many failed. */
export function lazyProgress(share: number): { readonly done: number; readonly failed: number } {
  const { requests, failAt } = RECORDED.startup.lazy;
  const done = Math.max(0, Math.min(requests, Math.floor(share * requests)));
  return { done, failed: failAt.filter((at) => at <= done).length };
}

/** Whether the service under `policy` answers a request at trace second `t` of the cost run. */
export function servingAt(policy: "strict" | "tolerant", t: number): boolean {
  if (policy === "tolerant") return true;
  const { stoppedAt, backAt } = RECORDED.cost.strict;
  return t < stoppedAt || t >= backAt;
}

/** Trace seconds the cost run replays. */
export const COST_SECONDS = RECORDED.cost.strict.requests;

/** Requests served by `policy` over the first `seconds` of the cost run. */
export function servedBy(policy: "strict" | "tolerant", seconds: number): number {
  let served = 0;
  for (let t = 0; t < Math.min(seconds, COST_SECONDS); t += 1)
    if (servingAt(policy, t)) served += 1;
  return served;
}

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  const { startup, order, errcheck } = RECORDED;
  switch (scene) {
    case "lazy": {
      const end = lazyProgress(1);
      return ok(
        startup.lazy.ready &&
          end.done === startup.lazy.requests &&
          end.failed === startup.lazy.failed &&
          !startup.lazy.namesVar,
      );
    }
    case "startup":
      return ok(
        startup.urlParse.err === "<nil>" &&
          startup.strict.exit === 1 &&
          !startup.strict.listened &&
          startup.strict.namesVar,
      );
    case "propagate":
      return ok(
        order.nocheck.panicked &&
          !order.nocheck.configInStack &&
          !order.nocheck.namesVar &&
          order.clamp.negative === order.clamp.billed &&
          order.clamp.errors === 0,
      );
    case "guard":
      return ok(!order.checked.loaded && order.checked.billed === 0 && order.checked.namesVar);
    case "errcheck":
      return ok(
        errcheck.dropped.calls.length > errcheck.droppedDefaults.calls.length &&
          errcheck.checked.calls.length === 0,
      );
    case "optional":
      return ok(
        servedBy("strict", COST_SECONDS) === RECORDED.cost.strict.served &&
          servedBy("tolerant", COST_SECONDS) === RECORDED.cost.tolerant.served,
      );
  }
}

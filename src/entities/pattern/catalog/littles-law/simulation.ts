/*
 * The scenes replay the recorded runs (recordedRuns.ts) of a real httptest server, except the
 * area scene, which draws a constructed example of three requests through the snippet's Meter
 * (snippets/littles-law/little.ts), so the drawing and the code agree on L, λ and W.
 *
 * Thumbnail scenario (THUMBNAIL): four bars for the measured L of the 8-worker server at 100,
 * 200, 300 and 360 requests per second grow from zero, and a mark for λW lands on the end of
 * each. The viewer should notice that the mark and the bar end meet at every load.
 */
import { lambdaW, Meter, type Window } from "@/snippets/littles-law/little";

import {
  POOL_RUNS,
  RATE_RUNS,
  RECORDED,
  type Run,
} from "@/entities/pattern/catalog/littles-law/recordedRuns";

/** One request of the constructed example: arrives and leaves, in seconds. */
export interface Visit {
  readonly id: string;
  readonly arrive: number;
  readonly depart: number;
}

/** Three requests in a 4 s window that starts and ends empty (the snippet test's example). */
export const AREA_VISITS: readonly Visit[] = [
  { id: "a", arrive: 0, depart: 2 },
  { id: "b", arrive: 1, depart: 3 },
  { id: "c", arrive: 2, depart: 3 },
];
export const AREA_SECONDS = 4;

/** Runs the visits through the snippet's Meter on a fake clock and returns the window. */
export function areaWindow(visits: readonly Visit[] = AREA_VISITS): Window {
  let now = 0;
  const meter = new Meter(() => now);
  const events = visits
    .flatMap((visit) => [
      { at: visit.arrive, visit, kind: "arrive" as const },
      { at: visit.depart, visit, kind: "depart" as const },
    ])
    .sort((a, b) => a.at - b.at || (a.kind === "depart" ? -1 : 1));
  const done = new Map<string, () => void>();
  for (const event of events) {
    now = event.at * 1000;
    if (event.kind === "arrive") done.set(event.visit.id, meter.begin());
    else done.get(event.visit.id)?.();
  }
  now = AREA_SECONDS * 1000;
  return meter.snapshot();
}

/** Number in the system at time t (seconds): the step curve under which the area is drawn. */
export function inSystemAt(t: number, visits: readonly Visit[] = AREA_VISITS): number {
  return visits.filter((visit) => visit.arrive <= t && t < visit.depart).length;
}

/** Area under the step curve from 0 to t, in request-seconds. */
export function areaUntil(t: number, visits: readonly Visit[] = AREA_VISITS): number {
  return visits.reduce(
    (sum, visit) => sum + Math.max(0, Math.min(t, visit.depart) - visit.arrive),
    0,
  );
}

export const runOf = (id: keyof typeof RECORDED.runs): Run => RECORDED.runs[id];
export const rateRuns = (): readonly Run[] => RATE_RUNS.map(runOf);
export const poolRuns = (): readonly Run[] => POOL_RUNS.map(runOf);

/** |λW - L| / L of a recorded run, from its own numbers. */
export const gapOf = (run: Run): number => Math.abs(run.lambdaW - run.l) / run.l;

export const THUMBNAIL = { periodMs: 6_000, stillAtMs: 5_000 } as const;

export type SceneId = "area" | "sweep" | "pool" | "unstable" | "tail";

/** What each scene must end on; story.test.ts checks the chapters against it. */
export function outcomeOf(scene: SceneId): "expected" | "unexpected" {
  const ok = (value: boolean) => (value ? "expected" : "unexpected");
  switch (scene) {
    case "area": {
      const window = areaWindow();
      return ok(
        Math.abs(window.l - lambdaW(window)) < 1e-12 &&
          areaUntil(AREA_SECONDS) === 5 &&
          window.inFlight === 0,
      );
    }
    case "sweep":
      return ok(rateRuns().every((run) => gapOf(run) < 0.005));
    case "pool": {
      const [w12, w8, w6, w4] = poolRuns();
      return ok(
        !!w12 &&
          !!w8 &&
          !!w6 &&
          !!w4 &&
          w12.p99Ms < w8.p99Ms &&
          w8.p99Ms < w6.p99Ms &&
          w6.p99Ms < w4.p99Ms &&
          w4.throughput < w4.lambda * 0.7,
      );
    }
    case "unstable": {
      const run = runOf("rate300_w4");
      return ok(run.wSecondMs > run.wFirstMs * 2 && run.lambdaWAll > run.l * 1.3);
    }
    case "tail": {
      const runs = rateRuns();
      const first = runs[0];
      const last = runs[runs.length - 1];
      return ok(!!first && !!last && last.p99Ms / first.p99Ms > 2 && last.wMs / first.wMs < 1.5);
    }
  }
}

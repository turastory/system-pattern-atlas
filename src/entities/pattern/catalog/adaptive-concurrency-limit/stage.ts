import type { COPY } from "@/entities/pattern/catalog/adaptive-concurrency-limit/copy";
import {
  phaseAt,
  type ConcurrencyRun,
  type Frame,
} from "@/entities/pattern/catalog/adaptive-concurrency-limit/simulation";
import type { ConcurrencyScene } from "@/entities/pattern/catalog/adaptive-concurrency-limit/story";
import type { Tone } from "@/shared/sim/palette";
import type { Permit } from "@/shared/sim/permits";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

export interface ChartBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** SVG path of `value(frame)` from 0 to `now`, on a chart spanning `runMs` and 0 to `max`. */
export function chartPath(
  run: ConcurrencyRun,
  now: number,
  runMs: number,
  box: ChartBox,
  max: number,
  value: (frame: Frame) => number,
  stepMs = 50,
): string {
  const points: string[] = [];
  for (let t = 0; t <= now; t += stepMs) {
    const x = box.x + (t / runMs) * box.w;
    const y = box.y + box.h - (Math.min(value(run.at(t)), max) / max) * box.h;
    points.push(`${points.length === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return points.join("");
}

/** Height of `value` on a chart box. */
export function chartY(box: ChartBox, value: number, max: number): number {
  return box.y + box.h - (Math.min(value, max) / max) * box.h;
}

/**
 * The worker pool at a frame: busy workers filled. The pool shows the current number of workers,
 * so it shrinks when a phase takes workers away.
 */
export function workerPermits(frame: Frame): Permit[] {
  return Array.from({ length: frame.workers }, (_, i) => ({
    tone: i < frame.busy ? "on" : "idle",
  }));
}

/** Latency more than twice the 50 ms a request takes with no queue reads as queued. */
export function latencyTone(frame: Frame, baselineMs: number): Tone {
  return frame.latencyP90 > 2 * baselineMs ? "block" : "on";
}

/** What the server is doing at `ms`. */
export function caption(copy: Copy, run: ConcurrencyRun, ms: number): string {
  const phase = phaseAt(run.params.server, ms);
  return copy.serving(phase.workers, phase.serviceMs);
}

/** The ending line of a scene: each row's p90 and throughput over the scene's outcome span. */
export function outcome(copy: Copy, scene: ConcurrencyScene, runs: readonly ConcurrencyRun[]) {
  const { fromMs, toMs } = scene.outcome;
  return scene.rows
    .map((row, index) => {
      const run = runs[index];
      if (!run) return "";
      const { p90, doneRps } = run.summary(fromMs, toMs);
      return copy.rowOutcome(copy.short[row.label], p90, doneRps);
    })
    .join(", ");
}

import type { COPY } from "@/entities/pattern/catalog/adaptive-throttling/copy";
import type {
  Fate,
  Frame,
  ThrottleRun,
} from "@/entities/pattern/catalog/adaptive-throttling/simulation";
import type { ThrottleScene } from "@/entities/pattern/catalog/adaptive-throttling/story";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

type Copy = (typeof COPY)[keyof typeof COPY];

/** How long a request takes to cross its lane on the stage. */
export const TRAVEL_MS = 400;

export interface Dot {
  readonly id: number;
  readonly fate: Fate;
  /** 0 when it left the client, 1 at the end of its lane. */
  readonly t: number;
}

/**
 * Requests on the stage at `now`, at most one per `everyMs` of each kind so a busy run stays
 * readable: dropped ones fall from the client, the rest travel to the backend and on.
 */
export function dots(run: ThrottleRun, now: number, everyMs = 25): Dot[] {
  const last = new Map<Fate, number>();
  const out: Dot[] = [];
  for (const e of run.between(now - TRAVEL_MS, now)) {
    const previous = last.get(e.fate);
    if (previous !== undefined && e.at - previous < everyMs) continue;
    last.set(e.fate, e.at);
    out.push({ id: e.id, fate: e.fate, t: (now - e.at) / TRAVEL_MS });
  }
  return out;
}

export interface ChartBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** SVG path of `value(frame)` from 0 to `now` on a chart spanning `runMs` and 0 to `max`. */
export function chartPath(
  run: ThrottleRun,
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

/** The client's send rate and the backend's capacity at `ms`. */
export function caption(copy: Copy, run: ThrottleRun, ms: number): string {
  const pick = <T extends { readonly fromMs: number }>(list: readonly T[]) =>
    list.filter((item) => item.fromMs <= ms).at(-1) ?? list[0]!;
  return copy.sending(pick(run.params.load).rps, pick(run.params.backend).capacity);
}

/** The ending line of a scene. */
export function outcome(copy: Copy, scene: ThrottleScene, runs: readonly ThrottleRun[]): string {
  const { outcome: spec } = scene;
  return scene.rows
    .map((row, index) => {
      const run = runs[index];
      if (!run) return "";
      const name = copy.short[row.label];
      if (spec.kind === "rates") {
        const { accepted, rejected } = run.rates(spec.fromMs, spec.toMs);
        return copy.rates(name, accepted, rejected);
      }
      const at = run.reachedAt(spec.fromMs, spec.rps, 0.95);
      return at === undefined
        ? copy.notYet(name, Math.round(run.at(scene.runMs).acceptRps))
        : copy.recovered(name, at - spec.fromMs);
    })
    .join(", ");
}

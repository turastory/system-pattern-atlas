import type {
  LockRun,
  MarkTone,
  Span,
} from "@/entities/pattern/catalog/distributed-lock/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** x of run time `at` on a timeline from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** Lane centres from `top` to `bottom`, evenly spaced. */
export function laneYs(count: number, top: number, bottom: number): readonly number[] {
  if (count <= 1) return [top];
  const step = (bottom - top) / (count - 1);
  return Array.from({ length: count }, (_, index) => top + index * step);
}

/** The part of a span drawn at run time `now`, or undefined before it starts. */
export function shownSpan(span: Span, now: number): Span | undefined {
  if (now < span.from) return undefined;
  return { ...span, to: Math.min(span.to, now) };
}

/** Tone of a span: holds blue, a stop amber, a dead or cut part red, a stale key red. */
export function spanTone(span: Span): MarkTone {
  if (span.kind === "hold") return "probe";
  if (span.kind === "stopped") return "block";
  if (span.kind === "down" || span.stale) return "fail";
  return "on";
}

/** Seconds shown at the end of the time axis, one decimal. */
export function spanLabel(scene: LockRun): string {
  return (scene.endMs / 1000).toFixed(1);
}

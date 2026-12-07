/*
 * Timing shared by the chapter scenes and the card thumbnail: one request at a time, travelling
 * from the client through the facade to one system and its answer coming back.
 */
import type { Served, SfRun } from "@/entities/pattern/catalog/strangler-fig/simulation";
import type { Point } from "@/shared/sim/geometry";

/** A run plays in about this long, at most 650 ms per request. */
const PLAY_TARGET_MS = 6_000;

export const stepMsOf = (run: SfRun): number => Math.min(650, PLAY_TARGET_MS / run.served.length);

export interface SfMoment {
  /** Requests finished. */
  readonly done: number;
  /** The request in flight and how far it has gone (0 to 1). */
  readonly current: { readonly step: number; readonly t: number } | null;
}

export function momentAt(run: SfRun, ms: number): SfMoment {
  const stepMs = stepMsOf(run);
  const total = run.served.length;
  const step = Math.floor(ms / stepMs);
  if (step >= total) return { done: total, current: null };
  return { done: step, current: { step, t: (ms - step * stepMs) / stepMs } };
}

/** Share of the step spent going out; the rest is the answer coming back. */
export const OUT_SHARE = 0.55;

/**
 * Box edges the packets travel between, in the drawing's units. Packets only move on the lanes
 * between boxes, never across a box's label.
 */
export interface Anchors {
  readonly clientOut: Point;
  readonly facadeIn: Point;
  readonly facadeOut: Point;
  readonly legacy: Point;
  readonly modern: Point;
}

export type Leg = readonly [Point, Point];

/**
 * The legs a request takes out, one after another: through the facade to the system that
 * answers, or straight to the new system without one. A shadowed read also sends a copy from
 * the facade to the new system, alongside the last leg.
 */
export function legsOf(run: SfRun, item: Served, anchors: Anchors): readonly (readonly Leg[])[] {
  if (!run.scenario.facade) return [[[anchors.clientOut, anchors.modern]]];
  const last: Leg[] = [[anchors.facadeOut, anchors[item.system]]];
  if (run.scenario.shadow) last.push([anchors.facadeOut, anchors.modern]);
  return [[[anchors.clientOut, anchors.facadeIn]], last];
}

/** Where the packets are at share `t` (0 to 1) of the way out; each slot gets equal time. */
export function packetsAt(
  slots: readonly (readonly Leg[])[],
  t: number,
): { readonly leg: Leg; readonly t: number }[] {
  const slot = Math.min(slots.length - 1, Math.floor(t * slots.length));
  const local = Math.min(1, t * slots.length - slot);
  return (slots[slot] ?? []).map((leg) => ({ leg, t: local }));
}

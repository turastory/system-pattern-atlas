/*
 * Timing shared by the chapter scenes and the card thumbnail: the legs of an order flow play one
 * after another, each taking the same time.
 */
import type { Leg } from "@/entities/pattern/catalog/microservices/simulation";
import type { Tone } from "@/shared/sim/palette";

export interface LegMoment {
  /** Legs finished. */
  readonly done: number;
  /** The leg in flight and how far it has gone (0 to 1), or null once all have finished. */
  readonly current: { readonly index: number; readonly t: number } | null;
}

export function legMomentAt(count: number, legMs: number, ms: number): LegMoment {
  const index = Math.floor(ms / legMs);
  if (index >= count) return { done: count, current: null };
  return { done: index, current: { index, t: (ms - index * legMs) / legMs } };
}

/** A declined reply is a failure; a release is the compensating step. */
export function legTone(leg: Leg): Tone {
  if (leg.kind === "declined") return "fail";
  if (leg.kind === "release") return "block";
  return "on";
}

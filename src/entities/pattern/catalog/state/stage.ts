/*
 * Drawing rules shared by the chapter scenes and the card thumbnail: events arrive one at a time
 * over the loop, and each lands as accepted, accepted but breaking a rule, or rejected.
 */
import type { Tone } from "@/shared/sim/palette";

/** Share of the loop before the first event arrives. */
export const FIRST_AT = 0.1;
/** Share of the loop by which every event has arrived. */
export const ALL_AT = 0.8;

/** How many of `count` events have arrived at `share` (0 to 1) of the loop. */
export function arrived(count: number, share: number): number {
  if (share < FIRST_AT) return 0;
  return Math.min(count, Math.floor(((share - FIRST_AT) / (ALL_AT - FIRST_AT)) * count) + 1);
}

/** Red when an accepted event broke a rule, blue when it was rejected, plain when accepted. */
export function stepTone(step: { accepted: boolean; broke?: string }): Tone {
  if (step.broke) return "fail";
  return step.accepted ? "on" : "probe";
}

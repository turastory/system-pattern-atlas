import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts.
 */
export const THUMB = {
  senders: 320,
  lenient: [
    4, 8, 11, 12, 13, 17, 18, 19, 23, 27, 30, 31, 34, 34, 38, 39, 40, 42, 47, 50, 54, 56, 60, 61,
    63, 66, 67, 68, 72, 75,
  ],
  strict: [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
} as const;

/** Amber for mistakes that got through or were tolerated, blue for strict receivers. */
export const LENIENT_COLOR = STATE.block.strong;
export const STRICT_COLOR = STATE.probe.strong;
export const REJECT_COLOR = STATE.fail.strong;
export const NEUTRAL_COLOR = FAINT;

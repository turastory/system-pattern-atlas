import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts.
 */
export const THUMB = {
  workers: [1, 2, 4, 6, 8],
  fixed: [1.0, 1.81, 2.83, 3.78, 4.02],
  scaled: [1.0, 1.89, 3.64, 5.25, 5.75],
  serialFraction: 0.1057,
} as const;

/** Amber for the fixed-size job and the serial step, blue for the scaled job and parallel work. */
export const FIXED_COLOR = STATE.block.strong;
export const SCALED_COLOR = STATE.probe.strong;
export const SERIAL_COLOR = STATE.block.strong;
export const PARALLEL_COLOR = STATE.probe.strong;
export const IDEAL_COLOR = FAINT;

export const twoDecimals = (value: number): string => value.toFixed(2);
export const oneDecimal = (value: number): string => value.toFixed(1);
/** Serial share as a percent with one decimal: 0.1057 becomes "10.6". */
export const percent = (share: number): string => (share * 100).toFixed(1);

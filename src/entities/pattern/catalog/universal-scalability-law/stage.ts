import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (the coherent series and its USL fit).
 */
export const THUMB = {
  relative: [1.0, 1.81, 2.58, 2.64, 2.63, 2.57, 2.39, 2.45, 2.46, 2.34],
  alpha: 0.0892,
  beta: 0.02811,
} as const;

/** Line colours: the N times line, Amdahl's fit, the USL fit and a fit on the first points only. */
export const LINE_COLOR = {
  ideal: FAINT,
  amdahl: STATE.block.strong,
  usl: STATE.probe.strong,
  head: STATE.fail.strong,
} as const;

export const LINE_TONE = {
  ideal: "idle",
  amdahl: "block",
  usl: "probe",
  head: "fail",
} as const;

/** "0.0892" for coefficients, trimmed to the digits the record keeps. */
export const coefficient = (value: number, digits: number): string => value.toFixed(digits);

/** One decimal for peaks, ceilings and errors. */
export const oneDecimal = (value: number): string => value.toFixed(1);

/** Two decimals for relative throughput. */
export const times = (value: number): string => value.toFixed(2);

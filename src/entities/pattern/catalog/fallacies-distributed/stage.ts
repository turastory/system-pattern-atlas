import { INK, STATE, WIRE } from "@/shared/sim/palette";

/** Request and reply lines are ink; a lost message and a second charge are red; waiting is amber. */
export const MESSAGE_COLOR = INK;
export const LOST_COLOR = STATE.fail.strong;
export const WAIT_COLOR = STATE.block.strong;
export const CHARGE_COLOR = STATE.probe.strong;
export const AXIS_COLOR = WIRE;

/** Linear map from virtual milliseconds to x between x0 and x1 over `axisMs`. */
export const timeX = (ms: number, x0: number, x1: number, axisMs: number): number =>
  x0 + (Math.min(ms, axisMs) / axisMs) * (x1 - x0);

export const twoDecimals = (value: number): string => value.toFixed(2);
/** 4179.84 becomes "4,179.84". */
export const grouped = (value: number): string =>
  value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

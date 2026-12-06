import { FAINT, INK, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (ca/user-*).
 */

/** ca/user-10 .. ca/user-100000: user ids and the head series Prometheus held. */
export const THUMB = {
  users: [10, 1_000, 10_000, 100_000],
  headSeries: [628, 1_618, 10_618, 100_618],
} as const;

/** Normal series grey-blue, a label that explodes red, a fix blue. */
export const OK = STATE.probe.strong;
export const BAD = STATE.fail.strong;
export const WARN = STATE.block.strong;
export const IDLE = FAINT;
export const TEXT = INK;

/** x on a log10 axis over [min, max] from x0 to x1, clamped. */
export function logX(value: number, min: number, max: number, x0: number, x1: number): number {
  const t =
    (Math.log10(Math.max(value, min)) - Math.log10(min)) / (Math.log10(max) - Math.log10(min));
  return x0 + Math.min(1, Math.max(0, t)) * (x1 - x0);
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Bytes as whole megabytes (10^6): 336592896 becomes "337MB". */
export function mb(bytes: number): string {
  return `${Math.round(bytes / 1e6)}MB`;
}

/** Milliseconds: two decimals below 1 ms, one below 100 ms, none above (107.19 is "107ms"). */
export function ms(value: number): string {
  const digits = value < 1 ? 2 : value < 100 ? 1 : 0;
  return `${value.toFixed(digits)}ms`;
}

/** Seconds shown as milliseconds, rounded like ms(): 0.4142 is "414ms". */
export function msOf(seconds: number): string {
  return ms(seconds * 1000);
}

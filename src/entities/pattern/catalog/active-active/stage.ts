import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both draw each backend's
 * utilization as a meter in the same tones.
 */

/** Utilization as the meter tone: ink while the side works, red once it is down or out. */
export const utilTone = (util: number, down: boolean): Tone =>
  down ? "fail" : util > 0.9 ? "block" : "on";

/** A share as a whole percent: "60%". */
export const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** A latency in ms as a short label: "12ms", or "-" when nothing finished. */
export const msLabel = (ms: number | null): string => (ms === null ? "-" : `${Math.round(ms)}ms`);

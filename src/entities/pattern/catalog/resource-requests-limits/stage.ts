import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads THUMB
 * instead of the recorded runs so the catalog does not load them; stage.test.ts checks it against
 * recordedRuns.ts (rr/throttle-nolimit and rr/throttle-limit).
 */

/** Every 5th request of the two throttle runs: send time and latency in ms. */
export const THUMB = {
  nolimit: {
    sent: [
      22, 1001, 1603, 2567, 2882, 3544, 3665, 3784, 4281, 5091, 5645, 6140, 6566, 6770, 7123, 7782,
      8435, 8869, 9420, 9844, 10485, 10774, 11211, 11680, 11899, 12481, 12774, 13332, 13576, 14126,
      14323, 14779, 15097, 15393, 16186, 16777, 17773, 18860, 19281, 19979, 20338, 20925, 21152,
      21810, 22522, 23267, 23569, 23906, 24409, 24603, 24998, 25487, 25863, 26523, 26953, 27643,
      28244, 28493, 29305, 29895, 30257, 30843, 31141, 31808, 32496, 32992, 33648, 33938, 34302,
      35542, 35927, 36987, 37146, 38059, 38310, 38852, 39299, 39580, 39907, 40322, 41090, 41650,
      42387, 42505, 43081, 43642, 43955, 44898, 45175, 46417, 46999, 47443, 48184, 48429, 48977,
      49833, 50533, 51162, 51774, 52259, 52620, 53160, 54055, 54449, 54701, 55523, 55877, 56087,
      56646, 57171, 57478, 57752, 58291, 59055, 59628,
    ],
    latency: [
      12, 24, 22, 31, 15, 16, 15, 11, 12, 28, 12, 28, 29, 11, 25, 25, 27, 21, 11, 14, 26, 24, 24,
      29, 18, 23, 15, 19, 11, 23, 17, 13, 13, 13, 21, 23, 27, 22, 20, 24, 24, 23, 21, 16, 25, 33,
      20, 17, 27, 20, 24, 12, 19, 27, 26, 11, 33, 18, 20, 21, 23, 27, 33, 24, 42, 19, 24, 26, 29,
      32, 12, 26, 15, 20, 21, 25, 17, 20, 17, 20, 22, 23, 24, 14, 14, 17, 19, 32, 25, 12, 18, 28,
      27, 19, 15, 25, 13, 22, 13, 22, 16, 16, 28, 30, 17, 19, 16, 21, 26, 20, 15, 19, 25, 23, 24,
    ],
  },
  limit: {
    sent: [
      22, 999, 1603, 2566, 2882, 3544, 3665, 3785, 4281, 5091, 5644, 6137, 6563, 6770, 7123, 7783,
      8435, 8869, 9420, 9845, 10485, 10773, 11211, 11679, 11899, 12481, 12774, 13332, 13577, 14127,
      14324, 14779, 15097, 15392, 16186, 16777, 17774, 18859, 19281, 19979, 20337, 20924, 21153,
      21810, 22522, 23266, 23569, 23906, 24408, 24602, 24998, 25487, 25863, 26522, 26953, 27643,
      28243, 28493, 29305, 29895, 30257, 30844, 31141, 31808, 32496, 32993, 33647, 33938, 34300,
      35542, 35927, 36987, 37147, 38059, 38311, 38852, 39264, 39580, 39907, 40323, 41090, 41650,
      42381, 42506, 43081, 43643, 43953, 44897, 45175, 46417, 47000, 47443, 48185, 48429, 48977,
      49833, 50533, 51162, 51774, 52258, 52620, 53161, 54056, 54449, 54702, 55520, 55878, 56087,
      56644, 57172, 57477, 57754, 58291, 59055, 59628,
    ],
    latency: [
      11, 30, 41, 32, 16, 11, 379, 177, 15, 21, 18, 109, 12, 74, 11, 15, 27, 19, 29, 17, 27, 20, 28,
      11, 19, 29, 23, 18, 71, 112, 128, 12, 14, 29, 22, 12, 20, 24, 26, 21, 22, 30, 89, 16, 26, 21,
      19, 19, 28, 21, 40, 14, 16, 110, 45, 20, 103, 169, 30, 21, 86, 29, 23, 28, 11, 22, 22, 115,
      42, 26, 29, 34, 98, 17, 16, 27, 14, 15, 23, 21, 27, 28, 26, 41, 13, 16, 18, 29, 22, 24, 50,
      12, 11, 11, 17, 31, 18, 25, 19, 204, 33, 24, 27, 28, 16, 92, 66, 51, 26, 66, 11, 15, 22, 18,
      14,
    ],
  },
  every: 5,
  endMs: 60_000,
} as const;

/** Answers grey, CPU-limited answers amber, throttling and kills red, requests blue. */
export const OK = FAINT;
export const SLOW = STATE.block.strong;
export const FAILED = STATE.fail.strong;
export const REQUEST = STATE.probe.strong;

/** The program the memory Pods ran: +8 MiB every 250 ms up to 96 MiB. */
export const HOG = { stepMiB: 8, everyMs: 250, maxMiB: 96, limitMiB: 64 } as const;

/** MiB the hog holds `ms` after its container started. */
export function heldMiB(ms: number): number {
  if (ms < 0) return 0;
  return Math.min(HOG.maxMiB, HOG.stepMiB * (Math.floor(ms / HOG.everyMs) + 1));
}

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/** y offset (0 at the bottom, `full` at the top) of a latency on a log scale from 10 ms to 1 s. */
export function latencyY(ms: number, full: number): number {
  if (!(ms > 10)) return 0;
  return Math.min(1, Math.log10(ms / 10) / 2) * full;
}

/** Whole numbers with thousands separators. */
export function count(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

/** Milliseconds as seconds with one decimal. */
export function seconds(ms: number): string {
  return (ms / 1000).toFixed(1);
}

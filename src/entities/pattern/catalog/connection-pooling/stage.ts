import { FAINT, STATE } from "@/shared/sim/palette";

/**
 * Drawing helpers shared by the story scenes and the card thumbnail. The thumbnail reads
 * THUMB_REQUESTS instead of the recorded runs so the catalog does not load them; stage.test.ts
 * checks these numbers against recordedRuns.ts.
 */

/** [start, ms, connectMs] of the first requests of cp/connect and cp/pool. */
export const THUMB_REQUESTS = {
  connect: [
    [0, 11.34, 8.13],
    [11.4, 5.7, 3.91],
    [17.1, 4.1, 2.66],
    [21.2, 4.65, 3.2],
    [25.8, 4.4, 2.74],
    [30.2, 5.75, 3.77],
    [36, 6.18, 3.8],
  ],
  pool: [
    [0, 10.73, 8.89],
    [10.7, 0.9, 0],
    [11.6, 0.8, 0],
    [12.4, 0.49, 0],
    [12.9, 0.75, 0],
    [13.7, 0.57, 0],
    [14.3, 0.61, 0],
    [14.9, 0.9, 0],
    [15.8, 1, 0],
    [16.8, 0.87, 0],
    [17.7, 0.85, 0],
    [18.5, 0.99, 0],
    [19.5, 0.93, 0],
    [20.4, 0.75, 0],
    [21.2, 0.61, 0],
    [21.8, 0.81, 0],
    [22.6, 0.67, 0],
    [23.3, 0.78, 0],
    [24.1, 1.05, 0],
    [25.1, 0.74, 0],
    [25.9, 1, 0],
    [26.9, 0.72, 0],
    [27.6, 0.63, 0],
    [28.2, 0.49, 0],
    [28.7, 0.47, 0],
    [29.2, 0.55, 0],
    [29.7, 0.42, 0],
    [30.2, 0.48, 0],
    [30.6, 0.52, 0],
    [31.2, 0.56, 0],
    [31.7, 0.51, 0],
    [32.2, 0.39, 0],
    [32.6, 0.4, 0],
    [33, 0.39, 0],
    [33.4, 0.37, 0],
    [33.8, 0.56, 0],
    [34.4, 0.37, 0],
    [34.7, 0.36, 0],
    [35.1, 0.36, 0],
    [35.4, 0.39, 0],
  ],
} as const satisfies Record<"connect" | "pool", readonly (readonly [number, number, number])[]>;

/** x of run time `at` on an axis from `x0` to `x1` over [0, endMs], clamped. */
export function timeX(endMs: number, at: number, x0: number, x1: number): number {
  return x0 + Math.min(1, Math.max(0, at / endMs)) * (x1 - x0);
}

/**
 * The two parts of a request bar up to time `now`: opening the connection (amber) and the
 * query on it (grey). Widths are in ms; a part not yet reached is 0.
 */
export function requestParts(
  start: number,
  ms: number,
  connectMs: number,
  now: number,
): { readonly connect: number; readonly query: number } {
  const done = Math.max(0, Math.min(ms, now - start));
  const connect = Math.min(done, connectMs);
  return { connect, query: done - connect };
}

/** Colour of opening a connection, of the query, and of a refused connection. */
export const COLOR = {
  connect: STATE.block.strong,
  query: FAINT,
  refused: STATE.fail.strong,
  wait: STATE.block.strong,
} as const;

/** Duration text: seconds with one decimal from 1 s up, ms with one decimal below 10, else whole ms. */
export function durationLabel(ms: number): { readonly value: string; readonly unit: "s" | "ms" } {
  if (ms >= 1000) return { value: (ms / 1000).toFixed(1), unit: "s" };
  if (ms < 10) return { value: ms.toFixed(1), unit: "ms" };
  return { value: String(Math.round(ms)), unit: "ms" };
}

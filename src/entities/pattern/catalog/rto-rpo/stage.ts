/*
 * Drawing helpers shared by the chapter scenes and the card thumbnail: both bin recorded writes
 * on a time strip as kept, lost (acknowledged, then missing after recovery) and failed.
 */
import type { RecordedRequest } from "@/entities/pattern/catalog/rto-rpo/simulation";

/** A time strip: left end, width and the recorded ms window it shows. */
export interface Strip {
  readonly x: number;
  readonly w: number;
  readonly from: number;
  readonly to: number;
}

export const stripX = (strip: Strip, ms: number): number =>
  strip.x +
  (Math.max(0, Math.min(ms - strip.from, strip.to - strip.from)) / (strip.to - strip.from)) *
    strip.w;

export interface Bin {
  readonly from: number;
  readonly kept: number;
  readonly lost: number;
  readonly failed: number;
}

/** Writes sent in [from, min(now, to)) per `binMs`: kept, lost and failed. Reads are left out. */
export function binWrites(
  requests: readonly RecordedRequest[],
  strip: Pick<Strip, "from" | "to">,
  now: number,
  binMs: number,
): Bin[] {
  const bins: Bin[] = [];
  for (let from = strip.from; from < Math.min(now, strip.to); from += binMs) {
    const end = Math.min(from + binMs, now);
    const own = requests.filter((r) => r[1] === 0 && r[0] >= from && r[0] < end);
    const failed = own.filter((r) => r[3] === 0).length;
    const lost = own.filter((r) => r[3] === 1 && r[5] === 1).length;
    bins.push({ from, kept: own.length - failed - lost, lost, failed });
  }
  return bins;
}

/** Recorded ms as seconds: "7.0s"; under one second "92ms"; under 10 ms "3.7ms". */
export const duration = (ms: number): string =>
  ms >= 1_000
    ? `${(ms / 1000).toFixed(1)}s`
    : ms < 10 && ms > 0
      ? `${ms.toFixed(1)}ms`
      : `${Math.round(ms)}ms`;

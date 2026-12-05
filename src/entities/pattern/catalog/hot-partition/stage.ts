import { TRAVEL_MS, type Run } from "@/entities/pattern/catalog/hot-partition/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** How long a finished run stays on screen before the loop starts over, in ms. */
export const HOLD_MS = 1200;

export interface WriteMark {
  readonly id: number;
  readonly partition: number;
  /** Share of the way to the partition, 0 at the client. */
  readonly t: number;
  /** Hot key writes in blue, throttled writes in red once they reach the partition. */
  readonly tone: Tone;
  readonly isThrottled: boolean;
}

/**
 * Writes on their way at `ms`: every throttled write, and one in `every` of the others so a
 * busy lane stays readable. A throttled write turns red over the last quarter of its way, where
 * the partition refuses it.
 */
export function writeMarks(run: Run, ms: number, every = 3): WriteMark[] {
  return run.writes
    .filter(
      (write) =>
        (write.isThrottled || write.id % every === 0) &&
        ms >= write.sentAt &&
        ms < write.sentAt + TRAVEL_MS,
    )
    .map((write) => {
      const t = (ms - write.sentAt) / TRAVEL_MS;
      const tone: Tone = write.isThrottled && t > 0.75 ? "fail" : write.isHot ? "probe" : "on";
      return { id: write.id, partition: write.partition, t, tone, isThrottled: write.isThrottled };
    });
}

/** A partition's tone: red while it throttles, idle when nothing arrives. */
export function partitionTone(rate: { received: number; throttled: number }): Tone | undefined {
  if (rate.throttled > 0) return "fail";
  return undefined;
}

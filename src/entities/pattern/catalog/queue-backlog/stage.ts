import type { QueueBacklogRun } from "@/entities/pattern/catalog/queue-backlog/simulation";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/**
 * Tones for a row of `slots` queue cells, each standing for `perCell` waiting messages. The
 * oldest messages fill the right end (next to the consumer). A cell turns red once its oldest
 * message has waited past the deadline: work the caller has already given up on.
 */
export function queueCells(
  run: QueueBacklogRun,
  ms: number,
  slots: number,
  perCell: number,
): Tone[] {
  const ages = run.waitingAges(ms);
  const deadline = run.params.deadlineMs;
  const tones: Tone[] = Array.from({ length: slots }, () => "idle");
  const filled = Math.min(slots, Math.ceil(ages.length / perCell));
  for (let cell = 0; cell < filled; cell++) {
    const oldest = ages[cell * perCell] ?? 0;
    tones[slots - 1 - cell] = deadline !== undefined && oldest > deadline ? "fail" : "on";
  }
  return tones;
}

/** Queue length sampled every `stepMs` from 0 up to `ms`. */
export function queueSeries(run: QueueBacklogRun, ms: number, stepMs: number): number[] {
  return Array.from({ length: Math.floor(ms / stepMs) + 1 }, (_, index) =>
    run.queueLength(index * stepMs),
  );
}

/** Seconds with one decimal. */
export const seconds = (ms: number) => (ms / 1000).toFixed(1);

/**
 * Positions (0 to 1) of the dots moving along a lane: one per `perDot` messages per second, at
 * most `maxDots`, all at the same speed so a busier lane looks denser.
 */
export function laneDots(rate: number, now: number, perDot = 60, maxDots = 5): number[] {
  const dots = rate <= 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / 700 + dot / dots) % 1);
}

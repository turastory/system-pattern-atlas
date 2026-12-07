/*
 * Timing shared by the chapter scenes and the card thumbnail: one step of the run at a time,
 * with a pause at the event between the two rounds.
 */
import type { Run } from "@/entities/pattern/catalog/sticky-session/simulation";

export interface Pace {
  /** Scene ms per step. */
  readonly stepMs: number;
  /** Scene ms the event holds the screen. */
  readonly pauseMs: number;
}

const PAUSE_MS = 900;
/** A run plays in about this long, whatever its number of steps. */
const PLAY_TARGET_MS = 6_400;

/** The pace a run plays at: at most 170 ms per step. */
export function paceOf(run: Run): Pace {
  const pauseMs = run.eventAt === null ? 0 : PAUSE_MS;
  return { stepMs: Math.min(170, (PLAY_TARGET_MS - pauseMs) / run.steps.length), pauseMs };
}

/** Scene ms from the first step until the last one has finished. */
export const playMs = (run: Run, pace: Pace): number =>
  run.steps.length * pace.stepMs + (run.eventAt === null ? 0 : pace.pauseMs);

export interface Moment {
  /** Steps finished before this moment. */
  readonly done: number;
  /** The step in flight and how far it has gone (0 to 1), or null during the event pause. */
  readonly current: { readonly index: number; readonly t: number } | null;
  /** Whether the event has happened. */
  readonly afterEvent: boolean;
}

export function momentAt(run: Run, pace: Pace, ms: number): Moment {
  const total = run.steps.length;
  const eventStart = run.eventAt === null ? Infinity : run.eventAt * pace.stepMs;
  const shifted = ms < eventStart ? ms : ms < eventStart + pace.pauseMs ? null : ms - pace.pauseMs;
  if (shifted === null) return { done: run.eventAt ?? total, current: null, afterEvent: true };
  const index = Math.floor(shifted / pace.stepMs);
  if (index >= total) return { done: total, current: null, afterEvent: run.eventAt !== null };
  return {
    done: index,
    current: { index, t: (shifted - index * pace.stepMs) / pace.stepMs },
    afterEvent: run.eventAt !== null && index >= run.eventAt,
  };
}

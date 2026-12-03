import {
  SlidingWindowSimulation,
  type Algorithm,
  type SimulationParams,
} from "@/entities/pattern/catalog/sliding-window/simulation";

/** Drawing helpers shared by the story scenes and the card thumbnail. */

/** A stretch of time the limiter counts now; `weight` (0 to 1) is how much each request counts. */
export interface CountedSpan {
  readonly from: number;
  readonly to: number;
  readonly weight: number;
}

/**
 * What `algorithm` counts at the simulation's clock, as spans on the time axis:
 * - fixed: from the current window's start to now;
 * - log: the last windowMs;
 * - counter: the previous window, weighted by its share still in range, and the current one;
 * - sub: every sub-window that overlaps the last windowMs.
 */
export function countedSpans(sim: SlidingWindowSimulation, algorithm: Algorithm): CountedSpan[] {
  const { windowMs } = sim.params.window;
  const now = sim.now;
  const start = Math.floor(now / windowMs) * windowMs;
  switch (algorithm) {
    case "fixed":
      return [{ from: start, to: now, weight: 1 }];
    case "log":
      return [{ from: Math.max(0, now - windowMs), to: now, weight: 1 }];
    case "counter": {
      const previous =
        start > 0 ? [{ from: start - windowMs, to: start, weight: sim.counter.weight(now) }] : [];
      return [...previous, { from: start, to: now, weight: 1 }];
    }
    case "sub": {
      const subMs = sim.sub.subMs;
      // The oldest sub-window still overlapping (now - windowMs, now].
      const oldest = Math.floor((now - windowMs) / subMs) * subMs;
      return [{ from: Math.max(0, oldest), to: now, weight: 1 }];
    }
  }
}

/** The limiter's count against its limit, e.g. "7/10" or "7.5/10" for the counter. */
export function countText(sim: SlidingWindowSimulation, algorithm: Algorithm): string {
  const value = sim.count(algorithm);
  const shown = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${shown}/${sim.params.window.limit}`;
}

/** The limiter has no room for another request right now. */
export function full(sim: SlidingWindowSimulation, algorithm: Algorithm): boolean {
  return sim.count(algorithm) + 1 > sim.params.window.limit;
}

/** Window boundaries in [0, untilMs]. */
export function boundaries(windowMs: number, untilMs: number): number[] {
  const out: number[] = [];
  for (let t = windowMs; t <= untilMs; t += windowMs) out.push(t);
  return out;
}

/**
 * A run advanced forward between frames in 50 ms steps instead of replayed from 0 each frame.
 * Starts over when asked for an earlier time, so a looping scene costs a few ticks a frame.
 */
export class Replay {
  sim: SlidingWindowSimulation;

  constructor(
    readonly params: SimulationParams,
    readonly runMs: number,
  ) {
    this.sim = new SlidingWindowSimulation(params);
  }

  at(ms: number): SlidingWindowSimulation {
    const target = Math.floor(Math.min(ms, this.runMs) / 50) * 50;
    if (this.sim.now > target) this.sim = new SlidingWindowSimulation(this.params);
    while (this.sim.now + 50 <= target) this.sim.advance(50);
    return this.sim;
  }
}

import {
  RateLimitingSimulation,
  THUMBNAIL_SCENARIO,
  type Algorithm,
  type Segment,
} from "@/entities/pattern/catalog/rate-limiting/simulation";
import type { LevelPart } from "@/shared/sim/level";
import type { Tone } from "@/shared/sim/palette";

/** Drawing helpers shared by the detail simulation and the card thumbnail. */

/** How much decision history the stage draws (the model keeps 3 s of arrivals). */
export const SPAN_MS = 3000;
/** A burst lasts this long and is centred on a window boundary. */
export const BURST_MS = 500;

/** A stretch of time when the client sends at its own rate instead of the base rate. */
export interface Episode {
  readonly fromMs: number;
  readonly toMs: number;
  readonly kind: "burst" | "flood";
  rps: number;
}

/**
 * The client's sending schedule. `segments` is the array the simulation reads every tick, so a
 * new base rate or a burst changes the load at once. The first episodes are the thumbnail's
 * (a burst of 40/s across the 2 s boundary, then 20/s from 4 s to 6 s).
 */
export class TrafficPlan {
  readonly segments: Segment[] = [];
  readonly episodes: Episode[] = [
    { fromMs: 1750, toMs: 2250, kind: "burst", rps: 40 },
    { fromMs: 4000, toMs: 6000, kind: "flood", rps: 20 },
  ];

  constructor(
    public base = 2,
    public burstRps = 40,
  ) {
    this.rebuild();
  }

  /** The episode under way at `now`, if any. */
  current(now: number): Episode | undefined {
    return this.episodes.find((e) => e.fromMs <= now && now < e.toMs);
  }

  /** True while an episode is under way or still to come. */
  busy(now: number): boolean {
    return this.episodes.some((e) => e.toMs > now);
  }

  /** A burst at `burstRps` for BURST_MS, centred on the next whole second at least 250 ms away. */
  burst(now: number, windowMs: number): void {
    if (this.busy(now)) return;
    const half = BURST_MS / 2;
    const boundary = Math.ceil((now + half) / windowMs) * windowMs;
    this.episodes.push({
      fromMs: boundary - half,
      toMs: boundary + half,
      kind: "burst",
      rps: this.burstRps,
    });
    this.rebuild();
  }

  setBase(rps: number): void {
    this.base = rps;
    this.rebuild();
  }

  /** A new burst rate applies to a burst under way or pending, and to later ones. */
  setBurst(now: number, rps: number): void {
    this.burstRps = rps;
    for (const episode of this.episodes) {
      if (episode.kind === "burst" && episode.toMs > now) episode.rps = rps;
    }
    this.rebuild();
  }

  /** Rewrites `segments` in place, oldest first, as the simulation's `rateAt` expects. */
  private rebuild(): void {
    const next: Segment[] = [{ fromMs: 0, rps: this.base }];
    for (const episode of this.episodes.toSorted((a, b) => a.fromMs - b.fromMs)) {
      next.push({ fromMs: episode.fromMs, rps: episode.rps });
      next.push({ fromMs: episode.toMs, rps: this.base });
    }
    this.segments.splice(0, this.segments.length, ...next);
  }
}

/** Requests let through and rejected with 429 by `algorithm` in the last `spanMs`. */
export function recentCounts(
  sim: RateLimitingSimulation,
  algorithm: Algorithm,
  spanMs = 1000,
): { allowed: number; rejected: number } {
  let allowed = 0;
  let rejected = 0;
  for (const arrival of sim.recent) {
    if (arrival.at <= sim.now - spanMs) continue;
    if (arrival.allowed[algorithm]) allowed += 1;
    else rejected += 1;
  }
  return { allowed, rejected };
}

/** The limiter is rejecting right now: a 429 within the last 200 ms. */
export function rejecting(sim: RateLimitingSimulation, algorithm: Algorithm): boolean {
  return recentCounts(sim, algorithm, 200).rejected > 0;
}

/** Window boundaries in the last `spanMs`, as ages (ms before now), newest first. */
export function boundaryAges(now: number, windowMs: number, spanMs = SPAN_MS): number[] {
  const ages: number[] = [];
  for (let t = Math.floor(now / windowMs) * windowMs; t > now - spanMs; t -= windowMs) {
    ages.push(now - t);
  }
  return ages;
}

/** What each limiter holds now, as cells against its limit, and the number shown with them. */
export interface LimiterLevel {
  readonly slots: number;
  readonly parts: readonly LevelPart[];
  /** The level as text: tokens left, or requests counted. */
  readonly value: string;
  /** Out of tokens or window full. */
  readonly full: boolean;
  /** Fixed window: share of the window gone; sliding window: weight of the previous window. */
  readonly share?: number;
  /** Sliding window: the previous and current window counts. */
  readonly previous?: number;
  readonly currentCount?: number;
}

export function limiterLevel(sim: RateLimitingSimulation, algorithm: Algorithm): LimiterLevel {
  const view = sim.view;
  const { windowMs, limit } = sim.params.window;
  if (algorithm === "token-bucket") {
    const { maxTokens } = sim.params.tokenBucket;
    return {
      slots: maxTokens,
      parts: [{ value: view.tokens, tone: "on" }],
      value: view.tokens.toFixed(1),
      full: view.tokens < 1,
    };
  }
  if (algorithm === "fixed-window") {
    return {
      slots: limit,
      parts: [{ value: view.fixedUsed, tone: "on" }],
      value: String(view.fixedUsed),
      full: view.fixedUsed >= limit,
      share: (sim.now - view.fixedWindowStart) / windowMs,
    };
  }
  // Sliding window counter: split the estimate into the previous window's weighted count and
  // the current window's count, both from the arrivals the stage keeps (3 s > 2 windows).
  const start = Math.floor(sim.now / windowMs) * windowMs;
  let previous = 0;
  let current = 0;
  for (const arrival of sim.recent) {
    if (!arrival.allowed["sliding-window"]) continue;
    if (arrival.at >= start) current += 1;
    else if (arrival.at >= start - windowMs) previous += 1;
  }
  const weight = 1 - (sim.now - start) / windowMs;
  return {
    slots: limit,
    parts: [
      { value: previous * weight, tone: "on", faded: true },
      { value: current, tone: "on" },
    ],
    value: view.slidingEstimate.toFixed(1),
    full: view.slidingEstimate + 1 > limit,
    share: weight,
    previous,
    currentCount: current,
  };
}

/** Decisions in the last `spanMs`: each arrival's age and whether it passed. */
export function decisions(
  sim: RateLimitingSimulation,
  algorithm: Algorithm,
  spanMs = SPAN_MS,
): { age: number; allowed: boolean; id: number }[] {
  return sim.recent
    .filter((a) => a.at > sim.now - spanMs)
    .map((a) => ({ age: sim.now - a.at, allowed: a.allowed[algorithm], id: a.id }));
}

/**
 * Dots moving along a lane at a rate (drawing only): up to `max` evenly spaced, as many as
 * `rate` per `per`, crossing in `hopMs`.
 */
export function flowDots(rate: number, now: number, hopMs: number, per = 5, max = 6): number[] {
  const count = Math.min(max, Math.round(rate / per));
  if (count <= 0) return [];
  const phase = (now % hopMs) / hopMs;
  return Array.from({ length: count }, (_, k) => (phase + k / count) % 1);
}

/** Tone of a limiter's node: amber while it answers 429. */
export function gateTone(sim: RateLimitingSimulation, algorithm: Algorithm): Tone | undefined {
  return rejecting(sim, algorithm) ? "block" : undefined;
}

/**
 * The thumbnail scenario advanced forward between frames in the same 50 ms steps as
 * `replayThumbnail`, instead of replayed from 0 each frame. Starts over when the loop wraps.
 */
export class ThumbnailReplay {
  private sim = new RateLimitingSimulation(THUMBNAIL_SCENARIO.base);

  at(loopMs: number): RateLimitingSimulation {
    const target = Math.floor(loopMs / 50) * 50;
    if (this.sim.now > target) this.sim = new RateLimitingSimulation(THUMBNAIL_SCENARIO.base);
    while (this.sim.now + 50 <= target) this.sim.advance(50);
    return this.sim;
  }
}

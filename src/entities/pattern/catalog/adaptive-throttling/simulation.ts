import { createRng } from "@/shared/sim/rng";
import {
  AdaptiveThrottle,
  type ThrottleConfig,
} from "@/snippets/adaptive-throttling/adaptiveThrottle";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): a client sends 80 requests/s to a backend that
 * can process 100/s; turning a request away costs the backend a quarter of processing one.
 * - Start: everything is accepted and the client throttle rejects nothing.
 * - Event: at 1 s the client starts sending 300/s.
 * - Notice: the backend first turns many requests away (amber at the backend); within about a
 *   second the client rejects about half locally (amber at the client) and the backend's
 *   accepts climb back to about 80/s.
 */

/**
 * Client-side adaptive throttling simulation: one client's requests at a fixed schedule go
 * through the throttle from the TypeScript example to one backend. The run is computed up front
 * in 1 ms ticks with a seeded random number per request, so a scene can be drawn at any time.
 *
 * Model rules:
 * - Requests come every 1000 / rps ms of the segment in force. With a throttle, each one is
 *   counted in `requests` and rejected locally with the throttle's probability; a rejected
 *   request never reaches the backend and is not retried.
 * - The backend has CPU for `capacity` units per second, earned every ms and saved up to 100 ms
 *   worth. Processing a request costs 1 unit; it accepts a request while it has a unit and
 *   rejects it otherwise. Rejecting costs `rejectCost` units, taken even when that leaves the
 *   balance below zero (down to minus 100 ms worth), so rejections eat into later accepts.
 * - The answer comes back at once; an accept is counted in `accepts` in the same ms.
 */

export interface Segment {
  readonly fromMs: number;
  readonly rps: number;
}

export interface BackendPhase {
  readonly fromMs: number;
  /** Requests per second the backend can process when it rejects nothing. */
  readonly capacity: number;
}

export interface SimulationParams {
  readonly load: readonly Segment[];
  readonly backend: readonly BackendPhase[];
  /** CPU to reject a request, as a share of processing one. */
  readonly rejectCost: number;
  /** Omit for a client with no throttle. */
  readonly throttle?: ThrottleConfig;
  readonly runMs: number;
  readonly seed: number;
}

/** The run every FRAME_MS. Rates look back over RECENT_MS. */
export interface Frame {
  readonly t: number;
  /** The throttle's reject probability now (0 with no throttle). */
  readonly p: number;
  readonly attemptRps: number;
  readonly localRejectRps: number;
  readonly acceptRps: number;
  readonly backendRejectRps: number;
}

export const FRAME_MS = 10;
export const RECENT_MS = 500;
const SAVE_MS = 100;

export type Fate = "local" | "accepted" | "rejected";

export interface Outcome {
  readonly id: number;
  readonly at: number;
  readonly fate: Fate;
}

function valueAt<T extends { readonly fromMs: number }>(list: readonly T[], ms: number): T {
  let current = list[0]!;
  for (const item of list) if (item.fromMs <= ms) current = item;
  return current;
}

export class ThrottleRun {
  readonly frames: readonly Frame[];
  private readonly events: readonly Outcome[];

  constructor(readonly params: SimulationParams) {
    const random = createRng(params.seed);
    const throttle = params.throttle ? new AdaptiveThrottle(params.throttle) : undefined;
    const events: Outcome[] = [];
    const frames: Frame[] = [];
    let credit = 0;
    let nextArrival = 0;

    for (let t = 0; t <= params.runMs; t += 1) {
      const { capacity } = valueAt(params.backend, t);
      const save = (capacity * SAVE_MS) / 1000;
      credit = Math.min(save, credit + capacity / 1000);
      while (nextArrival <= t) {
        const { rps } = valueAt(params.load, nextArrival);
        nextArrival += 1000 / rps;
        const roll = random();
        if (throttle && !throttle.allow(t, roll)) {
          events.push({ id: events.length, at: t, fate: "local" });
          continue;
        }
        if (credit >= 1) {
          credit -= 1;
          throttle?.accepted(t);
          events.push({ id: events.length, at: t, fate: "accepted" });
        } else {
          credit = Math.max(-save, credit - params.rejectCost);
          events.push({ id: events.length, at: t, fate: "rejected" });
        }
      }
      if (t % FRAME_MS === 0) {
        const counts = { local: 0, accepted: 0, rejected: 0 };
        for (let i = events.length - 1; i >= 0 && events[i]!.at > t - RECENT_MS; i -= 1) {
          counts[events[i]!.fate] += 1;
        }
        const perSecond = (n: number) => (n * 1000) / RECENT_MS;
        frames.push({
          t,
          p: throttle?.probability(t) ?? 0,
          attemptRps: perSecond(counts.local + counts.accepted + counts.rejected),
          localRejectRps: perSecond(counts.local),
          acceptRps: perSecond(counts.accepted),
          backendRejectRps: perSecond(counts.rejected),
        });
      }
    }
    this.frames = frames;
    this.events = events;
  }

  /** The frame at or before `ms`. */
  at(ms: number): Frame {
    const index = Math.max(0, Math.min(this.frames.length - 1, Math.floor(ms / FRAME_MS)));
    return this.frames[index]!;
  }

  /** Requests that arrived in (fromMs, toMs], oldest first. */
  between(fromMs: number, toMs: number): Outcome[] {
    return this.events.filter((e) => e.at > fromMs && e.at <= toMs);
  }

  /** Requests per second over [fromMs, toMs), by what happened to them. */
  rates(
    fromMs: number,
    toMs: number,
  ): { attempted: number; local: number; accepted: number; rejected: number } {
    const counts = { local: 0, accepted: 0, rejected: 0 };
    for (const e of this.events) if (e.at >= fromMs && e.at < toMs) counts[e.fate] += 1;
    const seconds = (toMs - fromMs) / 1000;
    const rate = (n: number) => Math.round(n / seconds);
    return {
      attempted: rate(counts.local + counts.accepted + counts.rejected),
      local: rate(counts.local),
      accepted: rate(counts.accepted),
      rejected: rate(counts.rejected),
    };
  }

  /** First frame time at or after `fromMs` where accepts reach `share` of `rps`. */
  reachedAt(fromMs: number, rps: number, share: number): number | undefined {
    return this.frames.find((f) => f.t >= fromMs && f.acceptRps >= share * rps)?.t;
  }
}

/** 80/s, then 300/s from 1 s. */
export const SURGE: readonly Segment[] = [
  { fromMs: 0, rps: 80 },
  { fromMs: 1000, rps: 300 },
];

/** A backend that can process 100 requests per second. */
export const BACKEND: readonly BackendPhase[] = [{ fromMs: 0, capacity: 100 }];

/** The same backend, able to process 400/s again from 3 s. */
export const RECOVERY: readonly BackendPhase[] = [
  { fromMs: 0, capacity: 100 },
  { fromMs: 3000, capacity: 400 },
];

/** The book's window of two minutes, shortened to 2 s so a scene can show it. */
export const SHORT_WINDOW = { windowMs: 2_000, bucketMs: 100 } as const;

export const REJECT_COST = 0.25;

export const THUMBNAIL_SCENARIO = {
  base: {
    load: SURGE,
    backend: BACKEND,
    rejectCost: REJECT_COST,
    throttle: { k: 2, ...SHORT_WINDOW },
    runMs: 5_000,
    seed: 7,
  },
  periodMs: 6_500,
  /** Shown when motion is reduced: the client throttling, the backend near 80 accepts/s. */
  stillAtMs: 4_000,
} as const satisfies { base: SimulationParams; periodMs: number; stillAtMs: number };

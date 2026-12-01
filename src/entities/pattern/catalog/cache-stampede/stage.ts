import {
  CacheStampedeSimulation,
  TICK_MS,
  type Query,
  type SimulationParams,
  type Tick,
} from "@/entities/pattern/catalog/cache-stampede/simulation";
import type { Tone } from "@/shared/sim/palette";

/*
 * Drawing helpers the detail stage and the card thumbnail share. They read the model's ticks
 * and queries; nothing here changes the model.
 */

/** Whether the database had work during this tick: a new query, or one left from before. */
function isBusy(tick: Tick, before: Tick | undefined): boolean {
  return tick.queries > 0 || (before !== undefined && before.dbRunning + before.dbQueued > 0);
}

/** The latest stretch of database work for the key: one expiry's queries and how long it ran. */
export interface Burst {
  /** Queries issued in the stretch: the stampede size. */
  readonly queries: number;
  readonly startAt: number;
  /** End of the last tick with work, or now while it runs. */
  readonly endAt: number;
  /** Still running or queued at the database. */
  readonly active: boolean;
}

export function latestBurst(sim: CacheStampedeSimulation): Burst | null {
  const { ticks } = sim;
  let last = ticks.length - 1;
  while (last >= 0 && !isBusy(ticks[last]!, ticks[last - 1])) last -= 1;
  if (last < 0) return null;
  let first = last;
  let queries = 0;
  while (first >= 0 && isBusy(ticks[first]!, ticks[first - 1])) {
    queries += ticks[first]!.queries;
    first -= 1;
  }
  const lastTick = ticks[last]!;
  return {
    queries,
    startAt: ticks[first + 1]!.at,
    endAt: lastTick.at + TICK_MS,
    active: last === ticks.length - 1 && lastTick.dbRunning + lastTick.dbQueued > 0,
  };
}

/**
 * How long the oldest request still waiting has waited. Waiting requests are answered in arrival
 * order (their own queries run first in, first out; lock waiters all get the loader's result),
 * so the oldest one is the first arrival in the burst not yet covered by the answers so far.
 */
export function oldestWaitMs(sim: CacheStampedeSimulation, burst: Burst | null): number {
  const last = sim.ticks.at(-1);
  if (!burst || !last || last.waiting === 0) return 0;
  const ticks = sim.ticks.filter((tick) => tick.at >= burst.startAt);
  let answered = ticks.reduce((total, tick) => total + tick.answered, 0);
  for (const tick of ticks) {
    const entered = tick.arrived - tick.hits - tick.stale;
    if (answered < entered) return sim.now - tick.at;
    answered -= entered;
  }
  return 0;
}

/** Per-second rate of a tick field over the last `windowMs`. */
export function recentRate(
  sim: CacheStampedeSimulation,
  field: "queries" | "hits" | "stale" | "answered" | "arrived",
  windowMs = 500,
): number {
  const count = Math.max(1, Math.round(windowMs / TICK_MS));
  const recent = sim.ticks.slice(-count);
  if (recent.length === 0) return 0;
  const sum = recent.reduce((total, tick) => total + tick[field], 0);
  return (sum * 1000) / (recent.length * TICK_MS);
}

/** Packets spread along a lane for a rate, moving with time. */
export function laneDots(rate: number, now: number, perDot = 40, maxDots = 8, periodMs = 900) {
  const dots = rate <= 0 ? 0 : Math.min(maxDots, Math.ceil(rate / perDot));
  return Array.from({ length: dots }, (_, dot) => (now / periodMs + dot / dots) % 1);
}

/** A pool cell's tone by what the query is for. */
export function queryTone(query: Query): Tone {
  if (query.kind === "uncached") return "fail";
  if (query.kind === "background" || query.kind === "early") return "probe";
  return "on";
}

/** Share of proxy_cache_valid left on the cached value, or undefined when there is none. */
export function freshShare(sim: CacheStampedeSimulation): number | undefined {
  const entry = sim.entry;
  if (entry === undefined || sim.now >= entry.expiresAt) return undefined;
  return (entry.expiresAt - sim.now) / sim.params.proxyCacheValidMs;
}

/** One chart point per `bucketMs`, the last `count` of them, each the peak within it. */
export interface ChartPoint {
  readonly db: number;
  readonly waiting: number;
  /** The key was expired or empty during the bucket. */
  readonly missing: boolean;
}

export function chartPoints(
  sim: CacheStampedeSimulation,
  count: number,
  bucketMs = 250,
): ChartPoint[] {
  const per = Math.max(1, Math.round(bucketMs / TICK_MS));
  const whole = Math.floor(sim.ticks.length / per);
  const from = Math.max(0, whole - count);
  const points: ChartPoint[] = [];
  for (let bucket = from; bucket < whole; bucket += 1) {
    const ticks = sim.ticks.slice(bucket * per, bucket * per + per);
    points.push({
      db: Math.max(...ticks.map((tick) => tick.dbRunning + tick.dbQueued)),
      waiting: Math.max(...ticks.map((tick) => tick.waiting)),
      missing: ticks.some((tick) => tick.cache !== "fresh"),
    });
  }
  return points;
}

/**
 * The thumbnail replays its runs from 0 whenever the loop time goes back and advances them
 * otherwise, so a frame costs only the ticks since the last one.
 */
export class Replay {
  private sims: CacheStampedeSimulation[];

  constructor(private readonly runs: readonly SimulationParams[]) {
    this.sims = runs.map((params) => new CacheStampedeSimulation(params));
  }

  at(timeMs: number): readonly CacheStampedeSimulation[] {
    const target = Math.floor(timeMs / TICK_MS) * TICK_MS;
    if (this.sims.some((sim) => sim.now > target)) {
      this.sims = this.runs.map((params) => new CacheStampedeSimulation(params));
    }
    for (const sim of this.sims) if (sim.now < target) sim.advance(target - sim.now);
    return this.sims;
  }
}

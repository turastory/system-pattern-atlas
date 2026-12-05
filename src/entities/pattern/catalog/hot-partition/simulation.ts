import { createRng } from "@/shared/sim/rng";
import {
  adaptiveLimits,
  PartitionLimiter,
  partitionOf,
  randomShardKey,
} from "@/snippets/hot-partition/partition";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: a client writes 300 times a second to a table of 4 partitions, each limited to 100
 *   writes a second; 1,000 ordinary keys hash evenly, about 50 a second per partition.
 * - Event: a third of the writes go to one popular key, song:7, which lives on partition 4.
 * - Notice: partition 4 takes 150 a second against its limit of 100 and throttles about 50 a
 *   second, while partitions 1 to 3 sit at half their limit.
 */

/**
 * Hot partition: one client, `partitions` partitions with `limitPerSecond` each (the shape of
 * DynamoDB's adaptive capacity example). Model rules (one tick is TICK_MS):
 * - Each tick the client sends `ratePerSecond` writes. A share `hotShare` goes to `hotKey`, the
 *   rest to one of `coldKeys` keys (seeded). With `suffixes` above 0 the hot key's writes go to
 *   `hotKey#0` .. `hotKey#(suffixes-1)` at random.
 * - `partitioning` "hash" places keys with `partitionOf` from the TypeScript example; "range"
 *   gives each partition a quarter of the id range and sends new, ever larger ids to the last.
 * - Each partition serves through a token bucket at its limit (`PartitionLimiter`); a write that
 *   finds no token is throttled.
 * - With `adaptive`, every ADAPT_MS the limits become `adaptiveLimits` of the demand in the last
 *   second: a partition over its limit gets its demand, up to `partitionMax`, while the table's
 *   total demand is within `tableLimit`.
 * Numbers this model produces are about the model, not about any real system.
 */

export const TICK_MS = 50;
export const ADAPT_MS = 500;
/** Writes travel this long from the client to a partition on stage. */
export const TRAVEL_MS = 300;

export interface SimulationParams {
  readonly partitions: number;
  readonly limitPerSecond: number;
  readonly tableLimit: number;
  readonly partitionMax: number;
  readonly ratePerSecond: number;
  readonly hotKey: string;
  readonly hotShare: number;
  readonly coldKeys: number;
  readonly suffixes: number;
  readonly partitioning: "hash" | "range";
  readonly adaptive: boolean;
  readonly runMs: number;
}

export interface Write {
  readonly id: number;
  readonly key: string;
  readonly partition: number;
  readonly sentAt: number;
  readonly isHot: boolean;
  readonly isThrottled: boolean;
}

export interface Tick {
  readonly at: number;
  /** Writes each partition received and throttled in this tick. */
  readonly received: readonly number[];
  readonly throttled: readonly number[];
  readonly limits: readonly number[];
}

export interface Run {
  readonly params: SimulationParams;
  readonly writes: readonly Write[];
  readonly ticks: readonly Tick[];
}

export function simulate(params: SimulationParams, seed = 2): Run {
  const random = createRng(seed);
  const limiter = new PartitionLimiter(params.partitions, params.limitPerSecond);
  const writes: Write[] = [];
  const ticks: Tick[] = [];
  const perTick = (params.ratePerSecond * TICK_MS) / 1000;
  let due = 0;
  let nextId = 0;
  for (let at = 0; at < params.runMs; at += TICK_MS) {
    if (params.adaptive && at > 0 && at % ADAPT_MS === 0) {
      const lastSecond = ticks.slice(-1000 / TICK_MS);
      const demand = Array.from(
        { length: params.partitions },
        (_, partition) =>
          lastSecond.reduce((sum, tick) => sum + (tick.received[partition] ?? 0), 0) *
          (1000 / (lastSecond.length * TICK_MS)),
      );
      limiter.setLimits(adaptiveLimits(params.limitPerSecond, demand, params));
    }
    const received = Array.from({ length: params.partitions }, () => 0);
    const throttled = Array.from({ length: params.partitions }, () => 0);
    due += perTick;
    const count = Math.floor(due);
    due -= count;
    for (let index = 0; index < count; index += 1) {
      const sentAt = at + (index * TICK_MS) / count;
      const isHot = random() < params.hotShare;
      const id = nextId;
      nextId += 1;
      let key: string;
      let partition: number;
      if (params.partitioning === "range") {
        key = `order:${1_000_000 + id}`;
        partition = params.partitions - 1;
      } else {
        key = isHot
          ? params.suffixes > 0
            ? randomShardKey(params.hotKey, params.suffixes, random)
            : params.hotKey
          : `user:${Math.floor(random() * params.coldKeys)}`;
        partition = partitionOf(key, params.partitions);
      }
      const isThrottled = !limiter.tryAcquire(partition, sentAt + TRAVEL_MS);
      received[partition] = (received[partition] ?? 0) + 1;
      if (isThrottled) throttled[partition] = (throttled[partition] ?? 0) + 1;
      writes.push({ id, key, partition, sentAt, isHot, isThrottled });
    }
    ticks.push({
      at,
      received,
      throttled,
      limits: Array.from({ length: params.partitions }, (_, partition) => limiter.limit(partition)),
    });
  }
  return { params, writes, ticks };
}

/** Per-second rates of each partition over the second before `ms`. */
export function ratesAt(run: Run, ms: number) {
  const window = run.ticks.filter((tick) => tick.at < ms && tick.at >= ms - 1000);
  const seconds = Math.max(TICK_MS, window.length * TICK_MS) / 1000;
  const sum = (pick: (tick: Tick) => readonly number[], partition: number) =>
    window.reduce((total, tick) => total + (pick(tick)[partition] ?? 0), 0) / seconds;
  return Array.from({ length: run.params.partitions }, (_, partition) => ({
    received: Math.round(sum((tick) => tick.received, partition)),
    throttled: Math.round(sum((tick) => tick.throttled, partition)),
    limit: window.at(-1)?.limits[partition] ?? run.params.limitPerSecond,
  }));
}

/** Throttled writes per second over the run's last second. */
export function throttledAtEnd(run: Run): number {
  return ratesAt(run, run.params.runMs).reduce((sum, rate) => sum + rate.throttled, 0);
}

export const BASE_PARAMS: SimulationParams = {
  partitions: 4,
  limitPerSecond: 100,
  tableLimit: 400,
  partitionMax: 250,
  ratePerSecond: 300,
  hotKey: "song:7",
  hotShare: 1 / 3,
  coldKeys: 1000,
  suffixes: 0,
  partitioning: "hash",
  adaptive: false,
  runMs: 4000,
};

export const THUMBNAIL_SCENARIO = {
  params: BASE_PARAMS,
  seed: 2,
  /** Shown when motion is reduced: partition 4 throttling. */
  stillAtMs: 2500,
} as const;

import { createRng } from "@/shared/sim/rng";
import {
  Backoff,
  CONFIG_NAMES,
  JITTER_KINDS,
  type JitterKind,
  type JitterPolicy,
} from "@/snippets/jitter/jitter";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below):
 * - Start: two runs side by side, "none" and "full", 100 clients each, same policy as
 *   application.yml (waitDuration 100ms, multiplier 2, exponentialMaxWaitDuration 2s).
 * - Event: at 0 ms all 100 clients call at once; the server takes 5 attempts per 10 ms.
 * - Notice: without jitter the retries arrive as tall spikes at 100, 300, 700, 1500 and 3100 ms
 *   with empty gaps between them; with full jitter they spread into a low band, the server does
 *   a third less work, and every client is done by 0.4 s instead of 3.15 s.
 */

/**
 * Jitter simulation: `clients` clients send their first attempt at the same moment against a
 * server that accepts `capacityPerSecond` attempts (Marc Brooker's contention setup, simplified).
 * A rejected attempt waits the next wait from the TypeScript example's `Backoff` and tries again
 * until it is accepted, so the run shows where retries land in time.
 * Model rules:
 * - Time moves in 10 ms ticks. Each attempt reaches the server 0 or 10 ms after it is sent
 *   (network variance), drawn from the seeded RNG.
 * - Per tick the server accepts up to its capacity in arrival order (client id breaks ties) and
 *   rejects the rest at once. Unused capacity does not carry over.
 * - Waits are rounded to whole ticks, with a minimum of one tick.
 */

export { CONFIG_NAMES, JITTER_KINDS };
export type { JitterKind, JitterPolicy };

export const TICK_MS = 10;
/** Upper bound of the network delay added to every attempt. */
export const NETWORK_SPREAD_MS = 10;
/** Width of one histogram bar. */
export const BUCKET_MS = 50;

export interface SimulationParams {
  readonly kind: JitterKind;
  readonly policy: JitterPolicy;
  readonly clients: number;
  readonly capacityPerSecond: number;
}

export type ClientPhase = "waiting" | "in-flight" | "done";

export interface Client {
  readonly id: number;
  phase: ClientPhase;
  /** Attempts sent so far. */
  attempts: number;
  /** When the next attempt is sent ("waiting") or reaches the server ("in-flight"). */
  at: number;
  /** The wait chosen after the last rejection, or null before the first. */
  lastWaitMs: number | null;
  readonly backoff: Backoff;
}

export interface Bucket {
  readonly start: number;
  /** Attempts that reached the server in this bucket. */
  arrivals: number;
  /** The part of `arrivals` that were retries. */
  retries: number;
  accepted: number;
  rejected: number;
}

export interface Counters {
  attempts: number;
  accepted: number;
  rejected: number;
}

export class JitterSimulation {
  now = 0;
  readonly clients: Client[];
  readonly buckets: Bucket[] = [];
  readonly counters: Counters = { attempts: 0, accepted: 0, rejected: 0 };
  /** Most retries that reached the server in one tick (first attempts left out). */
  peakRetriesPerTick = 0;
  /** When the last client was accepted, or null while some are still trying. */
  completedAt: number | null = null;
  private readonly random: () => number;
  private capacityCredit = 0;

  constructor(
    readonly params: SimulationParams,
    seed = 1,
  ) {
    this.random = createRng(seed);
    this.clients = Array.from({ length: params.clients }, (_, id) => ({
      id,
      phase: "waiting" as ClientPhase,
      attempts: 0,
      at: 0,
      lastWaitMs: null,
      backoff: new Backoff(params.kind, params.policy, this.random),
    }));
  }

  /** Clients not accepted yet. */
  get remaining(): number {
    return this.clients.filter((client) => client.phase !== "done").length;
  }

  /** Runs every tick whose start is before now + ms. */
  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now < end) {
      this.tick();
      this.now += TICK_MS;
    }
  }

  /** Runs until every client is accepted or `limitMs` passes. */
  runToCompletion(limitMs = 60_000): this {
    while (this.completedAt === null && this.now < limitMs) this.advance(TICK_MS);
    return this;
  }

  private tick(): void {
    for (const client of this.clients) {
      if (client.phase === "waiting" && client.at <= this.now) this.send(client);
    }
    const arriving = this.clients
      .filter((client) => client.phase === "in-flight" && client.at <= this.now)
      .sort((left, right) => left.at - right.at || left.id - right.id);
    const perTick = (this.params.capacityPerSecond * TICK_MS) / 1000;
    this.capacityCredit = Math.min(this.capacityCredit, 1) + perTick;
    const bucket = this.bucket();
    const retries = arriving.filter((client) => client.attempts > 1).length;
    bucket.arrivals += arriving.length;
    bucket.retries += retries;
    this.peakRetriesPerTick = Math.max(this.peakRetriesPerTick, retries);
    for (const client of arriving) {
      if (this.capacityCredit >= 1 - 1e-9) {
        this.capacityCredit -= 1;
        this.accept(client, bucket);
      } else {
        this.reject(client, bucket);
      }
    }
    if (this.completedAt === null && this.remaining === 0) this.completedAt = this.now;
  }

  private send(client: Client): void {
    client.attempts += 1;
    this.counters.attempts += 1;
    client.phase = "in-flight";
    const ticks = Math.floor(this.random() * (NETWORK_SPREAD_MS / TICK_MS + 1));
    client.at = this.now + ticks * TICK_MS;
  }

  private accept(client: Client, bucket: Bucket): void {
    this.counters.accepted += 1;
    bucket.accepted += 1;
    client.phase = "done";
  }

  private reject(client: Client, bucket: Bucket): void {
    this.counters.rejected += 1;
    bucket.rejected += 1;
    const waitMs = client.backoff.next();
    client.lastWaitMs = waitMs;
    client.phase = "waiting";
    client.at = this.now + Math.max(TICK_MS, Math.round(waitMs / TICK_MS) * TICK_MS);
  }

  private bucket(): Bucket {
    const index = Math.floor(this.now / BUCKET_MS);
    while (this.buckets.length <= index)
      this.buckets.push({
        start: this.buckets.length * BUCKET_MS,
        arrivals: 0,
        retries: 0,
        accepted: 0,
        rejected: 0,
      });
    return this.buckets[index] as Bucket;
  }
}

/** The policy in application.yml. */
export const POLICY: JitterPolicy = {
  waitDurationMs: 100,
  exponentialBackoffMultiplier: 2,
  exponentialMaxWaitDurationMs: 2000,
  randomizedWaitFactor: 0.5,
};

/** The scenario the catalog thumbnail replays: the same burst without and with full jitter. */
export const THUMBNAIL_SCENARIO = {
  kinds: ["none", "full"],
  params: { policy: POLICY, clients: 100, capacityPerSecond: 500 },
  periodMs: 4_000,
  /** Shown when motion is reduced: the no-jitter run between its 700 ms and 1500 ms spikes. */
  stillAtMs: 1_200,
} as const satisfies {
  kinds: readonly JitterKind[];
  params: Omit<SimulationParams, "kind">;
  periodMs: number;
  stillAtMs: number;
};

/** Replays both thumbnail runs from the start up to `ms`. */
export function replayThumbnail(ms: number): Record<"none" | "full", JitterSimulation> {
  const [none, full] = THUMBNAIL_SCENARIO.kinds.map((kind) => {
    const simulation = new JitterSimulation({ ...THUMBNAIL_SCENARIO.params, kind });
    simulation.advance(ms);
    return simulation;
  }) as [JitterSimulation, JitterSimulation];
  return { none, full };
}

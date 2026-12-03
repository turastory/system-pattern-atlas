import { allHands, tryHand } from "@/snippets/shuffle-sharding/shuffleShard";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): two fleets of 8 workers serving 28 customers.
 * - Start: top, plain sharding (4 shards of 2 workers, 7 customers each); bottom, shuffle
 *   sharding (each customer one of the 28 hands of 2 workers). Clients retry within the hand.
 * - Event: from 1 s one customer sends a poison request that crashes each worker it reaches.
 * - Notice: the poison customer takes down its 2 workers in both fleets. With plain sharding
 *   its whole row of 7 customers goes red; with shuffle sharding only the poison customer does,
 *   and the 12 customers that share one worker turn blue (answered after a retry).
 */

/**
 * Shuffle sharding simulation: `CUSTOMERS` customers call a fleet of `workers` workers, one
 * request per customer every tick. One customer also sends a poison request that crashes every
 * worker it reaches (the "poison request" of AWS's shuffle sharding articles, the "query of
 * death" of Grafana Mimir's docs).
 *
 * Model rules (one tick is 100 ms):
 * - Every customer has a hand of workers: all of them (`none`), the workers of its fixed shard
 *   (`fixed`, customer i in shard floor(i / 7), so a shard is a row of the stage's grid), or
 *   its own one of the C(workers, handSize) hands (`shuffle`, customer i gets hand i of
 *   `allHands` in shuffleShard.ts, so no two customers share a hand).
 * - A request goes to the hand's worker at a position that rotates every tick. With
 *   `isClientRetryEnabled` the client tries the rest of the hand in turn (`tryHand` in
 *   shuffleShard.ts) and fails only if every worker in the hand is down. Without it, a request
 *   that reached a crashed worker fails.
 * - From `poisonFromMs`, every `poisonEveryMs` the poison customer sends its poison request to
 *   the first live worker of its hand. It arrives `POISON_TRAVEL_MS` later and crashes that
 *   worker for the rest of the run. With no live worker left in the hand, it reaches nothing.
 * - With `replaceAfterMs` set, a crashed worker is dropped from every hand that long after the
 *   crash, and each of those hands takes a live worker it lacks instead, as Mimir's
 *   query-scheduler does with a querier that disconnected. With null, hands never change.
 * - A customer's state over the last `WINDOW_TICKS` requests: `down` if all failed, `partial`
 *   if some failed, `retried` if some needed a retry, `ok` otherwise.
 */

export const TICK_MS = 100;
export const WINDOW_TICKS = 6;
export const POISON_TRAVEL_MS = 300;
export const CUSTOMERS = 28;
/** Customers per fixed shard: 28 customers over 4 shards. */
export const SHARD_CUSTOMERS = 7;

export type Sharding = "none" | "fixed" | "shuffle";

export interface SimulationParams {
  readonly workers: number;
  readonly sharding: Sharding;
  /** Workers per hand (shuffle) or per shard (fixed). Ignored for `none`. */
  readonly handSize: number;
  readonly isClientRetryEnabled: boolean;
  /** How long after a crash the worker is replaced in every hand; null: never. */
  readonly replaceAfterMs: number | null;
  readonly poisonCustomer: number;
  readonly poisonFromMs: number;
  readonly poisonEveryMs: number;
}

export const DEFAULT_PARAMS: SimulationParams = {
  workers: 8,
  sharding: "shuffle",
  handSize: 2,
  isClientRetryEnabled: true,
  replaceAfterMs: null,
  // Hand 15 of allHands(8, 2) is [2, 5] (w3 and w6); fixed shard 2 is workers 4 and 5.
  poisonCustomer: 15,
  poisonFromMs: 1_000,
  poisonEveryMs: 600,
};

export type Outcome = "ok" | "retried" | "failed";
export type CustomerState = "ok" | "retried" | "partial" | "down";

export interface PoisonShot {
  readonly sentAt: number;
  readonly worker: number;
}

export interface Crash {
  readonly at: number;
  readonly worker: number;
}

function initialHands(params: SimulationParams): number[][] {
  const everyWorker = Array.from({ length: params.workers }, (_, w) => w);
  if (params.sharding === "none") return Array.from({ length: CUSTOMERS }, () => everyWorker);
  if (params.sharding === "fixed")
    return Array.from({ length: CUSTOMERS }, (_, i) => {
      const shard = Math.floor(i / SHARD_CUSTOMERS);
      return Array.from({ length: params.handSize }, (_, k) => shard * params.handSize + k);
    });
  const hands = allHands(params.workers, params.handSize);
  if (hands.length < CUSTOMERS) throw new RangeError("fewer hands than customers");
  return hands.slice(0, CUSTOMERS);
}

export class ShuffleShardingSimulation {
  now = 0;
  readonly params: SimulationParams;
  /** Each customer's current hand of worker indices. */
  readonly hands: number[][];
  readonly crashedAt: (number | null)[];
  readonly crashes: Crash[] = [];
  readonly shots: PoisonShot[] = [];
  /** Each customer's request outcomes, oldest first. */
  readonly outcomes: Outcome[][];
  private readonly replaced = new Set<number>();
  private tick = 0;

  constructor(params: SimulationParams = DEFAULT_PARAMS) {
    this.params = params;
    this.hands = initialHands(params).map((hand) => [...hand]);
    this.crashedAt = Array.from({ length: params.workers }, () => null);
    this.outcomes = Array.from({ length: CUSTOMERS }, () => []);
  }

  isDown(worker: number): boolean {
    return this.crashedAt[worker] !== null;
  }

  /** Advances by one tick. */
  step(): void {
    const { params } = this;
    this.now += TICK_MS;
    this.tick += 1;

    for (const shot of this.shots)
      if (shot.sentAt + POISON_TRAVEL_MS === this.now && !this.isDown(shot.worker)) {
        this.crashedAt[shot.worker] = this.now;
        this.crashes.push({ at: this.now, worker: shot.worker });
      }

    if (params.replaceAfterMs !== null)
      for (const { at, worker } of this.crashes)
        if (at + params.replaceAfterMs <= this.now && !this.replaced.has(worker)) {
          this.replaced.add(worker);
          this.replaceEverywhere(worker);
        }

    const sinceFirst = this.now - params.poisonFromMs;
    if (sinceFirst >= 0 && sinceFirst % params.poisonEveryMs === 0) {
      const inFlight = new Set(
        this.shots.filter((s) => s.sentAt + POISON_TRAVEL_MS > this.now).map((s) => s.worker),
      );
      const target = this.hands[params.poisonCustomer]?.find(
        (w) => !this.isDown(w) && !inFlight.has(w),
      );
      if (target !== undefined) this.shots.push({ sentAt: this.now, worker: target });
    }

    this.hands.forEach((hand, customer) => {
      this.outcomes[customer]?.push(this.request(hand, this.tick + customer));
    });
  }

  advanceTo(ms: number): this {
    while (this.now + TICK_MS <= ms) this.step();
    return this;
  }

  private request(hand: readonly number[], start: number): Outcome {
    const call = (worker: number) => {
      if (this.isDown(worker)) throw new Error(`worker ${worker} down`);
      return worker;
    };
    if (!this.params.isClientRetryEnabled)
      return this.isDown(hand[start % hand.length] as number) ? "failed" : "ok";
    try {
      return tryHand(hand, start, call).failures > 0 ? "retried" : "ok";
    } catch {
      return "failed";
    }
  }

  /** Drops `worker` from every hand; each hand takes a live worker it lacks, if any. */
  private replaceEverywhere(worker: number): void {
    const { workers } = this.params;
    this.hands.forEach((hand, customer) => {
      const index = hand.indexOf(worker);
      if (index < 0) return;
      // Candidates in an order that differs per customer, so replacements spread out.
      for (let k = 1; k < workers; k += 1) {
        const candidate = (worker + k * (customer % 2 === 0 ? 1 : workers - 1)) % workers;
        if (!this.isDown(candidate) && !hand.includes(candidate)) {
          hand[index] = candidate;
          return;
        }
      }
    });
  }

  /** Poison requests on their way at `now`, with how far they got (0 to 1). */
  inFlight(): { readonly worker: number; readonly t: number }[] {
    return this.shots
      .filter((s) => s.sentAt <= this.now && this.now < s.sentAt + POISON_TRAVEL_MS)
      .map((s) => ({ worker: s.worker, t: (this.now - s.sentAt) / POISON_TRAVEL_MS }));
  }

  customerState(customer: number): CustomerState {
    const recent = (this.outcomes[customer] ?? []).slice(-WINDOW_TICKS);
    const failed = recent.filter((o) => o === "failed").length;
    if (recent.length > 0 && failed === recent.length) return "down";
    if (failed > 0) return "partial";
    if (recent.includes("retried")) return "retried";
    return "ok";
  }

  /** How many customers are in each state now. */
  counts(): Record<CustomerState, number> {
    const counts: Record<CustomerState, number> = { ok: 0, retried: 0, partial: 0, down: 0 };
    for (let c = 0; c < CUSTOMERS; c += 1) counts[this.customerState(c)] += 1;
    return counts;
  }

  /** Workers crashed so far. */
  downCount(): number {
    return this.crashedAt.filter((at) => at !== null).length;
  }
}

/** Replays a run from the start up to `ms`. */
export function replay(params: SimulationParams, ms: number): ShuffleShardingSimulation {
  return new ShuffleShardingSimulation(params).advanceTo(ms);
}

export const THUMBNAIL_SCENARIO = {
  fixed: { ...DEFAULT_PARAMS, sharding: "fixed" } satisfies SimulationParams,
  shuffle: DEFAULT_PARAMS,
  periodMs: 5_000,
  /** Shown when motion is reduced: both poison hits landed. */
  stillAtMs: 3_200,
};

import {
  BoundedBuffer,
  Demand,
  maxThroughput,
  WindowedSubscriber,
} from "@/snippets/backpressure/backpressure";

/*
 * Thumbnail scenario (THUMBNAIL_SCENARIO below): the same producer and consumer, two ways.
 * - Start: a producer makes 100 items/s, the consumer finishes 50/s, both start empty.
 * - Top row, "unbounded": every item is buffered, so the buffer grows by about 50 per second.
 * - Bottom row, "credit": the consumer keeps request(8) outstanding; the producer sends only
 *   against demand, so the buffer never holds more than 8 and the producer runs at 50/s.
 * - Notice: the same rates give a buffer that keeps growing on top and one that stays small.
 */

/**
 * Backpressure model: a producer, a buffer in front of a consumer, and the consumer.
 *
 * Model rules (one tick is 10 ms):
 * - The producer is ready to send at `producerRate` items per second. The consumer works on one
 *   item at a time and takes 1000 / `consumerRate` ms per item.
 * - "unbounded": every item goes into the buffer.
 * - "block": the buffer refuses items at `highWaterMark` (BoundedBuffer); the producer waits
 *   and makes no new items while it waits (a source that can slow down).
 * - "drop": the same buffer, but the source can't wait; a refused item is dropped.
 * - "credit": Reactive Streams demand across a link with `delayMs` each way. The consumer
 *   requests `window` at the start and 1 per finished item (WindowedSubscriber). The producer
 *   sends only against demand (Demand), so items in flight plus buffered never exceed `window`.
 */

export const TICK_MS = 10;
/** Spacing of the recorded history (buffer length and counters). */
export const SAMPLE_MS = 100;

export type Mode = "unbounded" | "block" | "drop" | "credit";

export interface SimulationParams {
  readonly mode: Mode;
  /** Items per second the producer is ready to send. */
  readonly producerRate: number;
  /** Items per second the consumer finishes. */
  readonly consumerRate: number;
  /** For "block" and "drop": the buffer's limit. */
  readonly highWaterMark: number;
  /** For "credit": items kept requested, the n of request(n). */
  readonly window: number;
  /** For "credit": one-way delay of items and of request signals. */
  readonly delayMs: number;
}

export interface Item {
  readonly id: number;
  readonly madeAt: number;
  /** When it entered the consumer's buffer. */
  bufferedAt: number;
}

/** A message on the link: an item towards the consumer, or a request(n) towards the producer. */
export interface Flight {
  readonly kind: "item" | "request";
  readonly sentAt: number;
  readonly arrivesAt: number;
  readonly n: number;
  readonly item?: Item;
}

export interface Counters {
  produced: number;
  consumed: number;
  dropped: number;
  /** Ticks the producer was ready but couldn't send. */
  waitingTicks: number;
  /** Ticks the consumer had nothing to work on. */
  idleTicks: number;
  maxBuffer: number;
}

export interface Sample {
  readonly atMs: number;
  readonly buffer: number;
  readonly produced: number;
  readonly consumed: number;
  readonly dropped: number;
}

export class BackpressureSimulation {
  now = 0;
  /** Items waiting for the consumer. Unbounded mode has no limit. */
  readonly buffer: Item[] = [];
  readonly flights: Flight[] = [];
  readonly counters: Counters = {
    produced: 0,
    consumed: 0,
    dropped: 0,
    waitingTicks: 0,
    idleTicks: 0,
    maxBuffer: 0,
  };
  readonly history: Sample[] = [{ atMs: 0, buffer: 0, produced: 0, consumed: 0, dropped: 0 }];
  /** What the consumer works on, and when it finishes. */
  working: { readonly item: Item; readonly endsAt: number } | null = null;
  /** Buffered wait of the item the consumer took last. */
  lastWaitMs = 0;
  /** The producer has an item ready but can't send it. */
  waiting = false;
  readonly demand = new Demand();
  private readonly bounded: BoundedBuffer<Item> | null;
  private readonly subscriber: WindowedSubscriber | null;
  private readiness = 0;
  private nextId = 1;

  constructor(readonly params: SimulationParams) {
    const limited = params.mode === "block" || params.mode === "drop";
    this.bounded = limited ? new BoundedBuffer<Item>(params.highWaterMark) : null;
    this.subscriber =
      params.mode === "credit"
        ? new WindowedSubscriber(params.window, (n) => this.sendRequest(n))
        : null;
    this.subscriber?.start();
  }

  /** Requests the producer has received and not yet used. */
  get credits(): number {
    return this.demand.pending;
  }

  /** Items on the link towards the consumer. */
  get inFlight(): number {
    return this.flights.filter((flight) => flight.kind === "item").length;
  }

  /** Upper bound on the credit mode's rate: window items per round trip. */
  get creditCeiling(): number {
    return maxThroughput(this.params.window, this.params.delayMs * 2);
  }

  /** Share of the run so far, in whole percent, the consumer had nothing to work on. */
  get idlePercent(): number {
    return this.now === 0 ? 0 : Math.round((this.counters.idleTicks * TICK_MS * 100) / this.now);
  }

  /** Items per second over the last `windowMs` of recorded history. */
  rate(key: "produced" | "consumed" | "dropped", windowMs = 1000): number {
    const last = this.history.at(-1)!;
    const from = this.history.findLast((sample) => sample.atMs <= last.atMs - windowMs);
    const first = from ?? this.history[0]!;
    const span = last.atMs - first.atMs;
    return span === 0 ? 0 : Math.round(((last[key] - first[key]) * 1000) / span);
  }

  advance(ms: number): void {
    const end = this.now + ms;
    while (this.now + TICK_MS <= end) this.tick();
  }

  private tick(): void {
    this.now += TICK_MS;
    this.land();
    this.finish();
    this.start();
    this.produce();
    if (!this.working) this.counters.idleTicks += 1;
    this.counters.maxBuffer = Math.max(this.counters.maxBuffer, this.buffer.length);
    if (this.now % SAMPLE_MS === 0) {
      const { produced, consumed, dropped } = this.counters;
      this.history.push({
        atMs: this.now,
        buffer: this.buffer.length,
        produced,
        consumed,
        dropped,
      });
    }
  }

  private sendRequest(n: number): void {
    this.flights.push({
      kind: "request",
      sentAt: this.now,
      arrivesAt: this.now + this.params.delayMs,
      n,
    });
  }

  private land(): void {
    for (let i = 0; i < this.flights.length;) {
      const flight = this.flights[i]!;
      if (flight.arrivesAt > this.now) {
        i += 1;
        continue;
      }
      this.flights.splice(i, 1);
      if (flight.kind === "request") this.demand.request(flight.n);
      else if (flight.item) {
        flight.item.bufferedAt = this.now;
        this.buffer.push(flight.item);
      }
    }
  }

  private finish(): void {
    if (!this.working || this.working.endsAt > this.now) return;
    this.working = null;
    this.counters.consumed += 1;
    this.subscriber?.onProcessed();
  }

  private start(): void {
    if (this.working) return;
    const item = this.bounded ? this.bounded.take() : this.buffer.shift();
    if (!item) return;
    if (this.bounded) this.buffer.shift();
    this.lastWaitMs = this.now - item.bufferedAt;
    const workMs = Math.max(
      TICK_MS,
      Math.round(1000 / this.params.consumerRate / TICK_MS) * TICK_MS,
    );
    this.working = { item, endsAt: this.now + workMs };
  }

  private produce(): void {
    this.readiness += (this.params.producerRate * TICK_MS) / 1000;
    this.waiting = false;
    while (this.readiness >= 1) {
      const item: Item = { id: this.nextId, madeAt: this.now, bufferedAt: this.now };
      if (!this.send(item)) {
        if (this.params.mode === "drop") {
          this.nextId += 1;
          this.readiness -= 1;
          this.counters.produced += 1;
          this.counters.dropped += 1;
          continue;
        }
        // A producer that waits makes nothing new: it holds the one ready item.
        this.readiness = Math.min(this.readiness, 1);
        this.waiting = true;
        this.counters.waitingTicks += 1;
        return;
      }
      this.nextId += 1;
      this.readiness -= 1;
      this.counters.produced += 1;
    }
  }

  private send(item: Item): boolean {
    switch (this.params.mode) {
      case "unbounded":
        this.buffer.push(item);
        return true;
      case "block":
      case "drop":
        if (!this.bounded!.offer(item)) return false;
        this.buffer.push(item);
        return true;
      case "credit":
        if (!this.demand.tryTake()) return false;
        this.flights.push({
          kind: "item",
          sentAt: this.now,
          arrivesAt: this.now + this.params.delayMs,
          n: 1,
          item,
        });
        return true;
    }
  }
}

export const BASE_PARAMS = {
  mode: "unbounded",
  producerRate: 100,
  consumerRate: 50,
  highWaterMark: 8,
  window: 8,
  delayMs: 50,
} as const satisfies SimulationParams;

export const THUMBNAIL_SCENARIO = {
  rows: ["unbounded", "credit"],
  periodMs: 8000,
  /** Run time the loop shows before it starts over. */
  runMs: 6000,
  /** Shown when motion is reduced: the top buffer well past the bottom one. */
  stillAtMs: 5000,
} as const satisfies {
  rows: readonly Mode[];
  periodMs: number;
  runMs: number;
  stillAtMs: number;
};

/** Replays `params` from the start up to `ms`, in whole ticks. */
export function replay(params: SimulationParams, ms: number): BackpressureSimulation {
  const sim = new BackpressureSimulation(params);
  sim.advance(Math.floor(ms / TICK_MS) * TICK_MS);
  return sim;
}

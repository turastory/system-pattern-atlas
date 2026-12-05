import { BacklogQueue, type Order } from "@/snippets/queue-backlog/backlog";
import { createRng } from "@/shared/sim/rng";

/**
 * Queue backlog simulation. A producer puts messages on one queue at `arrivalPerSecond` (and
 * `burst.arrivalPerSecond` during the burst); `consumers` consumers each take one message at a
 * time and spend `serviceMs` on it. The queue is the TypeScript example's BacklogQueue, so the
 * order (fifo or lifo) and the TTL drop work as that code does.
 *
 * Model rules (one step is 1 ms; a run is computed whole and then read at any moment):
 * - Steady arrivals are evenly spaced. With `random`, gaps are exponential (Poisson arrivals)
 *   and service times exponential with mean `serviceMs`, one queue and one consumer: M/M/1.
 * - A free consumer takes the next message at once; take() first drops messages older than
 *   `ttlMs`.
 * - A message the consumer finishes more than `deadlineMs` after it arrived counts as late:
 *   the caller has already given up, so the work is wasted.
 * - `scaleOut` raises the number of consumers from that moment on.
 *
 * Thumbnail scenario: one consumer serves 100 messages/s and the producer sends 80/s. For one
 * second (1 s to 2 s) it sends 300/s, and about 200 messages pile up. Arrivals drop back to
 * 80/s, but only 20/s are left over for the backlog, so the queue takes about 10 s to drain.
 * The viewer should notice that a 1 s burst leaves a queue that is still long 7 s later.
 */

export interface SimulationParams {
  readonly arrivalPerSecond: number;
  readonly burst?: {
    readonly fromMs: number;
    readonly toMs: number;
    readonly arrivalPerSecond: number;
  };
  readonly serviceMs: number;
  readonly consumers: number;
  readonly scaleOut?: { readonly atMs: number; readonly consumers: number };
  readonly order: Order;
  /** Like RabbitMQ x-message-ttl: older messages are dropped instead of delivered. */
  readonly ttlMs?: number;
  /** How long the caller waits for a result. Leave out when nobody waits. */
  readonly deadlineMs?: number;
  readonly random: boolean;
  readonly seed: number;
  /** How far the run is computed, past what a scene shows, to find the recovery. */
  readonly horizonMs: number;
}

export interface MessageRecord {
  readonly arrivedAt: number;
  startedAt?: number;
  finishedAt?: number;
  droppedAt?: number;
}

export interface WindowTotals {
  readonly arrived: number;
  /** Finished within the deadline (all finished ones when there is none). */
  readonly onTime: number;
  readonly late: number;
  readonly dropped: number;
}

/** Messages in the queue at or under this count mean the backlog is gone. */
export const RECOVERED_QUEUE = 1;

export class QueueBacklogRun {
  readonly messages: MessageRecord[] = [];
  /** Waiting messages at the end of each millisecond. */
  readonly queueAt: Int32Array;
  /** Waiting plus in service at the end of each millisecond. */
  readonly inSystemAt: Int32Array;

  constructor(readonly params: SimulationParams) {
    const { horizonMs } = params;
    this.queueAt = new Int32Array(horizonMs);
    this.inSystemAt = new Int32Array(horizonMs);
    const rng = createRng(params.seed);
    const exponential = (mean: number) => -Math.log(1 - rng()) * mean;
    const rate = (ms: number) =>
      params.burst && ms >= params.burst.fromMs && ms < params.burst.toMs
        ? params.burst.arrivalPerSecond
        : params.arrivalPerSecond;

    const arrivals: number[] = [];
    let next = params.random ? exponential(1000 / rate(0)) : 0;
    while (next < horizonMs) {
      arrivals.push(next);
      const gap = 1000 / rate(next);
      next += params.random ? exponential(gap) : gap;
    }

    const queue = new BacklogQueue<MessageRecord>({
      order: params.order,
      ttlMs: params.ttlMs,
      onExpired: (message, now) => {
        message.body.droppedAt = now;
      },
    });
    const maxConsumers = Math.max(params.consumers, params.scaleOut?.consumers ?? 0);
    const busyUntil = Array.from({ length: maxConsumers }, () => 0);
    let nextArrival = 0;
    let inService = 0;
    const finishing: number[] = [];

    for (let ms = 0; ms < horizonMs; ms++) {
      while (nextArrival < arrivals.length && (arrivals[nextArrival] ?? Infinity) < ms + 1) {
        const record: MessageRecord = { arrivedAt: arrivals[nextArrival] ?? ms };
        this.messages.push(record);
        queue.push(record, record.arrivedAt);
        nextArrival += 1;
      }
      for (let index = finishing.length - 1; index >= 0; index--) {
        if ((finishing[index] ?? Infinity) <= ms) {
          finishing.splice(index, 1);
          inService -= 1;
        }
      }
      const active =
        params.scaleOut && ms >= params.scaleOut.atMs
          ? params.scaleOut.consumers
          : params.consumers;
      for (let consumer = 0; consumer < active; consumer++) {
        if ((busyUntil[consumer] ?? 0) > ms) continue;
        const message = queue.take(ms);
        if (!message) break;
        const service = params.random ? exponential(params.serviceMs) : params.serviceMs;
        // A consumer that freed up during the last step starts at that moment, not at the step.
        const start = Math.max(ms - 1, busyUntil[consumer] ?? 0, message.enqueuedAt);
        message.body.startedAt = start;
        message.body.finishedAt = start + service;
        busyUntil[consumer] = start + service;
        finishing.push(start + service);
        inService += 1;
      }
      queue.expire(ms);
      this.queueAt[ms] = queue.length;
      this.inSystemAt[ms] = queue.length + inService;
    }
  }

  private clamp(ms: number): number {
    return Math.max(0, Math.min(this.params.horizonMs - 1, Math.floor(ms)));
  }

  queueLength(ms: number): number {
    return this.queueAt[this.clamp(ms)] ?? 0;
  }

  /** Messages waiting at `ms`, oldest first, as their ages in ms. */
  waitingAges(ms: number): number[] {
    return this.messages
      .filter(
        (message) =>
          message.arrivedAt <= ms &&
          !(message.startedAt !== undefined && message.startedAt <= ms) &&
          !(message.droppedAt !== undefined && message.droppedAt <= ms),
      )
      .map((message) => ms - message.arrivedAt);
  }

  oldestAge(ms: number): number {
    return this.waitingAges(ms)[0] ?? 0;
  }

  /** Arrival rate at `ms`, per second. */
  arrivalRate(ms: number): number {
    const { burst, arrivalPerSecond } = this.params;
    return burst && ms >= burst.fromMs && ms < burst.toMs
      ? burst.arrivalPerSecond
      : arrivalPerSecond;
  }

  /** Messages per second the consumers can process at `ms`. */
  processRate(ms: number): number {
    const { scaleOut, consumers, serviceMs } = this.params;
    const active = scaleOut && ms >= scaleOut.atMs ? scaleOut.consumers : consumers;
    return active * (1000 / serviceMs);
  }

  isLate(message: MessageRecord): boolean {
    const { deadlineMs } = this.params;
    return (
      deadlineMs !== undefined &&
      message.finishedAt !== undefined &&
      message.finishedAt - message.arrivedAt > deadlineMs
    );
  }

  /** Outcomes of messages arriving in [from, to), counted as they stand at `asOf`. */
  totals(from = 0, to = this.params.horizonMs, asOf = Infinity): WindowTotals {
    let arrived = 0;
    let onTime = 0;
    let late = 0;
    let dropped = 0;
    for (const message of this.messages) {
      if (message.arrivedAt < from || message.arrivedAt >= to || message.arrivedAt > asOf) continue;
      arrived += 1;
      if (message.droppedAt !== undefined && message.droppedAt <= asOf) dropped += 1;
      else if (message.finishedAt !== undefined && message.finishedAt <= asOf) {
        if (this.isLate(message)) late += 1;
        else onTime += 1;
      }
    }
    return { arrived, onTime, late, dropped };
  }

  /** Outcomes of messages that finished or were dropped in [from, to). */
  outcomesBetween(from: number, to: number): Omit<WindowTotals, "arrived"> {
    let onTime = 0;
    let late = 0;
    let dropped = 0;
    for (const message of this.messages) {
      if (message.droppedAt !== undefined) {
        if (message.droppedAt >= from && message.droppedAt < to) dropped += 1;
      } else if (
        message.finishedAt !== undefined &&
        message.finishedAt >= from &&
        message.finishedAt < to
      ) {
        if (this.isLate(message)) late += 1;
        else onTime += 1;
      }
    }
    return { onTime, late, dropped };
  }

  /** First ms at or after `afterMs` with the queue down to RECOVERED_QUEUE, or null. */
  recoveredAt(afterMs: number): number | null {
    for (let ms = Math.max(0, Math.floor(afterMs)); ms < this.params.horizonMs; ms++) {
      if ((this.queueAt[ms] ?? 0) <= RECOVERED_QUEUE) return ms;
    }
    return null;
  }

  /** Largest queue seen in [0, to). */
  peakQueue(to = this.params.horizonMs): number {
    let peak = 0;
    for (let ms = 0; ms < Math.min(to, this.params.horizonMs); ms++)
      peak = Math.max(peak, this.queueAt[ms] ?? 0);
    return peak;
  }

  /**
   * The three numbers of Little's law over [0, to): L (time-average messages in the system),
   * λ (arrivals per second) and W (average time in the system of the messages that finished).
   */
  little(to: number): { inSystem: number; arrivalPerSecond: number; timeInSystemMs: number } {
    const end = Math.max(1, Math.min(to, this.params.horizonMs));
    let area = 0;
    for (let ms = 0; ms < end; ms++) area += this.inSystemAt[ms] ?? 0;
    const arrived = this.messages.filter((message) => message.arrivedAt < end);
    const finished = arrived.filter(
      (message) => message.finishedAt !== undefined && message.finishedAt <= end,
    );
    const time = finished.reduce(
      (sum, message) => sum + ((message.finishedAt ?? 0) - message.arrivedAt),
      0,
    );
    return {
      inSystem: area / end,
      arrivalPerSecond: arrived.length / (end / 1000),
      timeInSystemMs: finished.length === 0 ? 0 : time / finished.length,
    };
  }
}

const runs = new WeakMap<SimulationParams, QueueBacklogRun>();

/** The run for `params`, computed once per params object. */
export function runFor(params: SimulationParams): QueueBacklogRun {
  const cached = runs.get(params);
  if (cached) return cached;
  const run = new QueueBacklogRun(params);
  runs.set(params, run);
  return run;
}

/** One consumer at 100/s, 80/s arriving, a 300/s burst from 1 s to 2 s. */
export const BURST_PARAMS: SimulationParams = {
  arrivalPerSecond: 80,
  burst: { fromMs: 1000, toMs: 2000, arrivalPerSecond: 300 },
  serviceMs: 10,
  consumers: 1,
  order: "fifo",
  deadlineMs: 1000,
  random: false,
  seed: 1,
  horizonMs: 20_000,
};

export const THUMBNAIL_SCENARIO = {
  params: BURST_PARAMS,
  periodMs: 10_000,
  /** Shown when motion is reduced: the burst is long over and the queue is still long. */
  stillAtMs: 6_000,
} as const;

/**
 * Queue-based load leveling, the parts the simulation runs:
 *
 * - `LevelingQueue`: the buffer between producers and the service. With `maxLength` it
 *   behaves like a RabbitMQ queue with `x-max-length` and `x-overflow: reject-publish`: once
 *   full, a new message is refused and the publisher gets a nack, so the limit reaches the
 *   producer instead of the queue growing. Without `maxLength` it only grows.
 * - `desiredConsumers`: how many consumers to run for a backlog, from the AWS target tracking
 *   rule for SQS: backlog per instance = messages / instances, and the target is the acceptable
 *   backlog per instance = acceptable latency / time per message.
 */

export interface Message<T> {
  readonly body: T;
  readonly enqueuedAt: number;
}

export type PublishResult = "ack" | "nack";

export class LevelingQueue<T> {
  private readonly messages: Message<T>[] = [];

  /** `maxLength` undefined: no limit. */
  constructor(readonly maxLength?: number) {
    if (maxLength !== undefined && (!Number.isInteger(maxLength) || maxLength < 0)) {
      throw new RangeError(`maxLength must be a non-negative integer, got ${maxLength}`);
    }
  }

  get length(): number {
    return this.messages.length;
  }

  /** Time the oldest message has waited at `now`, or 0 when empty. */
  oldestAgeMs(now: number): number {
    const oldest = this.messages[0];
    return oldest ? now - oldest.enqueuedAt : 0;
  }

  /** Enqueues unless the queue is full (reject-publish); "nack" tells the publisher it wasn't. */
  publish(body: T, now: number): PublishResult {
    if (this.maxLength !== undefined && this.messages.length >= this.maxLength) return "nack";
    this.messages.push({ body, enqueuedAt: now });
    return "ack";
  }

  /** The oldest message, for a consumer that is free to work on it. */
  take(): Message<T> | undefined {
    return this.messages.shift();
  }
}

/** Messages one consumer may hold back while staying within `acceptableLatencyMs`. */
export function acceptableBacklogPerConsumer(
  acceptableLatencyMs: number,
  msPerMessage: number,
): number {
  return Math.floor(acceptableLatencyMs / msPerMessage);
}

/**
 * Consumers needed so the backlog per consumer is at most `targetBacklog`, kept between `min`
 * and `max`. The `max` bound is what keeps the consumers from passing the overload on to the
 * service they call.
 */
export function desiredConsumers(
  backlog: number,
  targetBacklog: number,
  min: number,
  max: number,
): number {
  const needed = Math.ceil(backlog / targetBacklog);
  return Math.min(max, Math.max(min, needed));
}

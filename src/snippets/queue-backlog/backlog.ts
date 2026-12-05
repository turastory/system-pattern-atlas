/**
 * Queue backlog arithmetic and a consumer-side queue that keeps old messages from eating the
 * capacity a backlog needs to drain.
 *
 * - littlesLaw: the average number of messages in the system is the arrival rate times the
 *   average time each one spends there (L = λW).
 * - drainTimeMs: once arrivals fall back below the processing rate, a backlog shrinks only by
 *   the spare rate, so the time to drain it is backlog / (processing rate - arrival rate).
 * - BacklogQueue keeps messages in arrival order. take() first drops messages older than ttlMs
 *   (they sit at the front), then hands out the oldest (fifo) or the newest (lifo) message.
 */

export type Order = "fifo" | "lifo";

export interface QueuedMessage<T> {
  readonly body: T;
  /** Milliseconds on the caller's clock when the message entered the queue. */
  readonly enqueuedAt: number;
}

export interface BacklogQueueOptions<T> {
  readonly order: Order;
  /** Messages that waited longer than this are dropped instead of processed. */
  readonly ttlMs?: number;
  /** Called for each dropped message, e.g. to send it to a dead-letter queue. */
  readonly onExpired?: (message: QueuedMessage<T>, now: number) => void;
}

/** Average number of messages in the system: arrivals per second times seconds spent there. */
export function littlesLaw(arrivalPerSecond: number, averageTimeInSystemMs: number): number {
  return arrivalPerSecond * (averageTimeInSystemMs / 1000);
}

/**
 * Time to work through `backlog` messages while new ones still arrive. Infinity when nothing
 * is left over for the backlog.
 */
export function drainTimeMs(
  backlog: number,
  arrivalPerSecond: number,
  processPerSecond: number,
): number {
  const spare = processPerSecond - arrivalPerSecond;
  if (backlog <= 0) return 0;
  if (spare <= 0) return Infinity;
  return (backlog / spare) * 1000;
}

export class BacklogQueue<T> {
  private readonly items: QueuedMessage<T>[] = [];
  private head = 0;

  constructor(private readonly options: BacklogQueueOptions<T>) {}

  get length(): number {
    return this.items.length - this.head;
  }

  push(body: T, now: number): void {
    this.items.push({ body, enqueuedAt: now });
  }

  /** Drops every message older than ttlMs and returns them, oldest first. */
  expire(now: number): QueuedMessage<T>[] {
    const { ttlMs, onExpired } = this.options;
    const dropped: QueuedMessage<T>[] = [];
    if (ttlMs === undefined) return dropped;
    while (this.head < this.items.length) {
      const oldest = this.items[this.head];
      if (!oldest || now - oldest.enqueuedAt <= ttlMs) break;
      this.head += 1;
      dropped.push(oldest);
      onExpired?.(oldest, now);
    }
    this.compact();
    return dropped;
  }

  /** The next message to process, after dropping expired ones. */
  take(now: number): QueuedMessage<T> | undefined {
    this.expire(now);
    if (this.length === 0) return undefined;
    const message = this.options.order === "lifo" ? this.items.pop() : this.items[this.head++];
    this.compact();
    return message;
  }

  /** Age of the oldest waiting message, 0 when the queue is empty. */
  oldestAgeMs(now: number): number {
    const oldest = this.items[this.head];
    return oldest ? now - oldest.enqueuedAt : 0;
  }

  /** Waiting messages, oldest first. */
  peekAll(): readonly QueuedMessage<T>[] {
    return this.items.slice(this.head);
  }

  private compact(): void {
    if (this.head > 1024 && this.head * 2 > this.items.length) {
      this.items.splice(0, this.head);
      this.head = 0;
    }
    if (this.head === this.items.length) {
      this.items.length = 0;
      this.head = 0;
    }
  }
}

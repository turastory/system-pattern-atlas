/**
 * Backpressure in two forms the simulation runs:
 *
 * - `BoundedBuffer`: a buffer with a high-water mark. `offer` refuses an item once the buffer
 *   holds `highWaterMark` items, so a producer in the same process waits (or drops) instead of
 *   letting the buffer grow. Node.js `writable.write()` signals the same limit by returning
 *   false; a Go channel send blocks on a full buffer.
 * - `Demand`: the producer side of Reactive Streams demand. The consumer calls `request(n)`;
 *   requests add up (rule 3.8), n <= 0 is an error (rule 3.9), and the producer sends only
 *   while demand is left (rule 1.1). `WindowedSubscriber` keeps `window` items requested: it
 *   asks for `window` at the start and for one more after each item it finishes.
 *
 * Across a network the demand signal takes a round trip, so at most `window` items are sent
 * per round trip: `maxThroughput(window, rttMs)`.
 */

export class BoundedBuffer<T> {
  private readonly items: T[] = [];

  constructor(readonly highWaterMark: number) {
    if (!Number.isInteger(highWaterMark) || highWaterMark <= 0) {
      throw new RangeError(`highWaterMark must be a positive integer, got ${highWaterMark}`);
    }
  }

  get length(): number {
    return this.items.length;
  }

  get isFull(): boolean {
    return this.items.length >= this.highWaterMark;
  }

  /** Adds `item` unless the buffer is full; false tells the producer to wait or drop it. */
  offer(item: T): boolean {
    if (this.isFull) return false;
    this.items.push(item);
    return true;
  }

  take(): T | undefined {
    return this.items.shift();
  }

  peek(): T | undefined {
    return this.items[0];
  }
}

/** Reactive Streams treats a demand of 2^63-1 as unbounded (rule 3.17); JS stops at 2^53-1. */
const UNBOUNDED = Number.MAX_SAFE_INTEGER;

export class Demand {
  private outstanding = 0;

  /** Items the producer may still send. */
  get pending(): number {
    return this.outstanding;
  }

  /** Adds `n` to the demand (rule 3.8). Throws on n <= 0, which rule 3.9 makes an error. */
  request(n: number): void {
    if (!Number.isInteger(n) || n <= 0) {
      throw new RangeError(`request(n) needs n > 0, got ${n}`);
    }
    this.outstanding = Math.min(UNBOUNDED, this.outstanding + n);
  }

  /** Uses one unit of demand; false means the producer must not send now (rule 1.1). */
  tryTake(): boolean {
    if (this.outstanding === 0) return false;
    if (this.outstanding !== UNBOUNDED) this.outstanding -= 1;
    return true;
  }
}

/** Keeps `window` items requested from the producer through `request`. */
export class WindowedSubscriber {
  constructor(
    readonly window: number,
    private readonly request: (n: number) => void,
  ) {}

  /** Called once the subscription starts. */
  start(): void {
    this.request(this.window);
  }

  /** Called after each item is processed: replaces it with one more requested item. */
  onProcessed(): void {
    this.request(1);
  }
}

/** Upper bound on items per second when `window` items may be unanswered per round trip. */
export function maxThroughput(window: number, rttMs: number): number {
  return (window * 1000) / rttMs;
}

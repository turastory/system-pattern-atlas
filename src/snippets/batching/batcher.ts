/**
 * Request batching in the style of DataLoader: callers ask for one key each, and the batcher
 * sends the keys that arrived together to `loadMany` as one call (for example one
 * `WHERE id = ANY(...)` query instead of one query per key).
 *
 * A batch is sent when it reaches `maxBatchSize` keys, or `maxWaitMs` after its first key.
 * With `maxWaitMs: 0` it waits only until the current job's microtasks have run, which is
 * enough for loads issued in one loop (`Promise.all(ids.map(load))`). DataLoader's default
 * works the same way: one frame of execution. Loads from separate events (two HTTP requests)
 * land in different frames and need a longer window to meet.
 *
 * The recorded batching runs on this page call this file against PostgreSQL 17.
 */
export interface BatcherOptions {
  /** Keys per call to loadMany. Default: no limit. */
  readonly maxBatchSize?: number;
  /** How long the first key of a batch waits for others, in ms. Default 0. */
  readonly maxWaitMs?: number;
}

interface Pending<V> {
  readonly resolve: (value: V) => void;
  readonly reject: (error: unknown) => void;
}

export class Batcher<K, V> {
  private readonly loadMany: (keys: readonly K[]) => Promise<readonly (V | Error)[]>;
  private readonly maxBatchSize: number;
  private readonly maxWaitMs: number;
  private queue = new Map<K, Pending<V>[]>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private isScheduled = false;
  /** Sizes of the batches sent so far, in order. */
  readonly batchSizes: number[] = [];

  constructor(
    /** Returns one value per key, in the same order. An Error in a slot fails only that key. */
    loadMany: (keys: readonly K[]) => Promise<readonly (V | Error)[]>,
    options: BatcherOptions = {},
  ) {
    this.loadMany = loadMany;
    this.maxBatchSize = options.maxBatchSize ?? Infinity;
    this.maxWaitMs = options.maxWaitMs ?? 0;
  }

  load(key: K): Promise<V> {
    return new Promise<V>((resolve, reject) => {
      const waiting = this.queue.get(key);
      // The same key twice in one batch is asked for once.
      if (waiting) waiting.push({ resolve, reject });
      else this.queue.set(key, [{ resolve, reject }]);
      if (this.queue.size >= this.maxBatchSize) this.flush();
      else this.schedule();
    });
  }

  private schedule() {
    if (this.isScheduled) return;
    this.isScheduled = true;
    if (this.maxWaitMs > 0) this.timer = setTimeout(() => this.flush(), this.maxWaitMs);
    else queueMicrotask(() => this.flush());
  }

  private flush() {
    clearTimeout(this.timer);
    this.isScheduled = false;
    if (this.queue.size === 0) return;
    const batch = this.queue;
    this.queue = new Map();
    const keys = [...batch.keys()];
    this.batchSizes.push(keys.length);
    this.loadMany(keys).then(
      (values) => {
        if (values.length !== keys.length) {
          const error = new Error(
            `loadMany returned ${values.length} values for ${keys.length} keys`,
          );
          for (const waiters of batch.values()) for (const w of waiters) w.reject(error);
          return;
        }
        keys.forEach((key, index) => {
          const value = values[index]!;
          for (const w of batch.get(key)!)
            if (value instanceof Error) w.reject(value);
            else w.resolve(value);
        });
      },
      // One failed call fails every key in the batch.
      (error: unknown) => {
        for (const waiters of batch.values()) for (const w of waiters) w.reject(error);
      },
    );
  }
}

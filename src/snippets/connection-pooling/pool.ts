/**
 * A client-side connection pool: connections are opened once and lent out again and again,
 * instead of opening one per request (for PostgreSQL that is a TCP connect, the startup and
 * authentication messages, and a new backend process on the server).
 *
 * - The pool holds at most `max` connections, idle and lent out together. node-postgres's
 *   pg.Pool defaults `max` to 10.
 * - `acquire` takes an idle connection at once, opens a new one while under `max`, and otherwise
 *   waits. A released connection goes to the caller that has waited longest (first in, first
 *   out, as pg.Pool queues its callers).
 * - A caller still waiting after `acquireTimeoutMillis` gets a PoolTimeoutError (0 waits
 *   forever). pg.Pool has no option of this name; its docs describe `connectionTimeoutMillis`
 *   as the wait when connecting a new client, 0 (no timeout) by default.
 * - A connection idle for `idleTimeoutMillis` is closed (0 keeps it; pg.Pool's default is
 *   10000).
 *
 * Every acquired connection must be released, also when the query fails; `use` does that.
 * The recorded connection-pooling runs on this page call this file against PostgreSQL 17.
 */
export interface PoolOptions {
  readonly max: number;
  readonly acquireTimeoutMillis?: number;
  readonly idleTimeoutMillis?: number;
}

export interface Factory<C> {
  readonly create: () => Promise<C>;
  readonly destroy: (connection: C) => Promise<void>;
}

export class PoolTimeoutError extends Error {
  constructor(waitedMs: number) {
    super(`timeout acquiring a connection after ${waitedMs}ms`);
    this.name = "PoolTimeoutError";
  }
}

interface Waiter<C> {
  readonly resolve: (connection: C) => void;
  readonly reject: (error: unknown) => void;
  timer?: ReturnType<typeof setTimeout>;
}

export interface PoolStats {
  /** Connections open or being opened. */
  readonly total: number;
  readonly idle: number;
  readonly inUse: number;
  readonly waiting: number;
  /** Connections opened since the pool started. */
  readonly created: number;
}

export class Pool<C> {
  private readonly factory: Factory<C>;
  private readonly max: number;
  private readonly acquireTimeoutMillis: number;
  private readonly idleTimeoutMillis: number;
  private readonly idle: { connection: C; timer?: ReturnType<typeof setTimeout> }[] = [];
  private readonly waiters: Waiter<C>[] = [];
  private total = 0;
  private created = 0;

  constructor(factory: Factory<C>, options: PoolOptions) {
    if (options.max < 1) throw new Error("max must be at least 1");
    this.factory = factory;
    this.max = options.max;
    this.acquireTimeoutMillis = options.acquireTimeoutMillis ?? 0;
    this.idleTimeoutMillis = options.idleTimeoutMillis ?? 0;
  }

  get stats(): PoolStats {
    return {
      total: this.total,
      idle: this.idle.length,
      inUse: this.total - this.idle.length,
      waiting: this.waiters.length,
      created: this.created,
    };
  }

  acquire(): Promise<C> {
    const idle = this.idle.pop();
    if (idle) {
      clearTimeout(idle.timer);
      return Promise.resolve(idle.connection);
    }
    if (this.total < this.max) return this.open();
    return new Promise<C>((resolve, reject) => {
      const waiter: Waiter<C> = { resolve, reject };
      if (this.acquireTimeoutMillis > 0)
        waiter.timer = setTimeout(() => {
          this.waiters.splice(this.waiters.indexOf(waiter), 1);
          reject(new PoolTimeoutError(this.acquireTimeoutMillis));
        }, this.acquireTimeoutMillis);
      this.waiters.push(waiter);
    });
  }

  /** Give a connection back. A broken one is closed, and its place opened anew for a waiter. */
  release(connection: C, isBroken = false): void {
    if (isBroken) {
      this.total--;
      void this.factory.destroy(connection);
      const waiter = this.waiters.shift();
      if (waiter) {
        clearTimeout(waiter.timer);
        this.open().then(waiter.resolve, waiter.reject);
      }
      return;
    }
    const waiter = this.waiters.shift();
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.resolve(connection);
      return;
    }
    const entry: { connection: C; timer?: ReturnType<typeof setTimeout> } = { connection };
    if (this.idleTimeoutMillis > 0)
      entry.timer = setTimeout(() => {
        this.idle.splice(this.idle.indexOf(entry), 1);
        this.total--;
        void this.factory.destroy(connection);
      }, this.idleTimeoutMillis);
    this.idle.push(entry);
  }

  /** Acquire, run `work`, and release even when `work` throws. */
  async use<T>(work: (connection: C) => Promise<T>): Promise<T> {
    const connection = await this.acquire();
    try {
      return await work(connection);
    } finally {
      this.release(connection);
    }
  }

  /** Close the idle connections and refuse the waiters. */
  async end(): Promise<void> {
    for (const waiter of this.waiters.splice(0)) {
      clearTimeout(waiter.timer);
      waiter.reject(new Error("pool ended"));
    }
    const idle = this.idle.splice(0);
    this.total -= idle.length;
    await Promise.all(
      idle.map((entry) => {
        clearTimeout(entry.timer);
        return this.factory.destroy(entry.connection);
      }),
    );
  }

  private async open(): Promise<C> {
    this.total++;
    try {
      const connection = await this.factory.create();
      this.created++;
      return connection;
    } catch (error) {
      this.total--;
      throw error;
    }
  }
}

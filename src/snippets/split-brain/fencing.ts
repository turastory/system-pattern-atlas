/**
 * A lease lock with fencing tokens, as the lock runs on this page use it:
 * - The lock service grants the lock for a lease and hands out a token that grows with every
 *   grant (with etcd, the revision of the lock key).
 * - A holder may stop between checking its lease and writing (GC pause, SIGSTOP). By then the
 *   lease can have expired and another holder can have written.
 * - So the store, not the holder, decides: it keeps the highest token that has written and
 *   refuses a write with a lower one.
 */

export interface Grant {
  readonly holder: string;
  readonly token: number;
  /** Lease end in the lock service's clock (ms). */
  readonly expiresAt: number;
}

/** Grants a lock for `leaseMs`; a new holder can take it only once the lease has expired. */
export class LeaseLock {
  #current: Grant | undefined;
  #lastToken: number;

  constructor(
    private readonly leaseMs: number,
    firstToken = 0,
  ) {
    if (!(leaseMs > 0)) throw new RangeError("leaseMs must be > 0");
    this.#lastToken = firstToken;
  }

  /** The grant, or undefined while another holder's lease is still running. */
  acquire(holder: string, now: number): Grant | undefined {
    const current = this.#current;
    if (current && current.holder !== holder && now < current.expiresAt) return undefined;
    this.#lastToken += 1;
    this.#current = { holder, token: this.#lastToken, expiresAt: now + this.leaseMs };
    return this.#current;
  }
}

export type WriteResult = "applied" | "stale";

/** A store that applies a write only when its token is at least the highest one seen. */
export class FencedStore<T> {
  readonly #rows = new Map<string, { readonly value: T; readonly fence: number }>();

  write(key: string, token: number, value: T): WriteResult {
    const row = this.#rows.get(key);
    if (row && token < row.fence) return "stale";
    this.#rows.set(key, { value, fence: token });
    return "applied";
  }

  read(key: string): { readonly value: T; readonly fence: number } | undefined {
    return this.#rows.get(key);
  }
}

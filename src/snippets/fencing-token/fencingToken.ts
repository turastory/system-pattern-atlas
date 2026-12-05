/**
 * Fencing tokens on a store that offers only compare-and-set on a version (a conditional put,
 * like a version column or an If-Match header):
 * - The issuer hands out a larger token with every grant. Like a database sequence, a refused
 *   grant may use up a number too; only the order matters.
 * - The writer keeps the highest token beside the value. It reads, refuses a token lower than
 *   the stored one, and writes with the version it read. If anyone wrote in between, the
 *   version no longer matches and it reads again, so the token check and the write act as one
 *   step. A client that checks the token and then writes unconditionally leaves a gap instead.
 */

export interface Grant {
  readonly holder: string;
  readonly token: number;
  /** Lease end in the issuer's clock (ms). */
  readonly expiresAt: number;
}

/** Grants one lock with a lease; each attempt takes the next number, granted or not. */
export class TokenIssuer {
  #current: Grant | undefined;
  #next = 1;

  constructor(private readonly leaseMs: number) {
    if (!(leaseMs > 0)) throw new RangeError("leaseMs must be > 0");
  }

  /** The grant, or undefined while another holder's lease is still running. */
  grant(holder: string, now: number): Grant | undefined {
    const token = this.#next++;
    const current = this.#current;
    if (current && current.holder !== holder && now < current.expiresAt) return undefined;
    this.#current = { holder, token, expiresAt: now + this.leaseMs };
    return this.#current;
  }
}

export interface Versioned<T> {
  readonly value: T;
  readonly version: number;
}

/** What the store offers: a read with a version, and a put that applies only on that version. */
export interface CasStore<T> {
  get(key: string): Versioned<T> | undefined;
  /** `expected` undefined means "only if the key is absent". Returns false on a mismatch. */
  putIf(key: string, value: T, expected: number | undefined): boolean;
}

export interface Fenced<T> {
  readonly body: T;
  readonly fence: number;
}

export type FencedResult = "applied" | "stale";

/** Writes `body` under `token` unless a higher token has already written `key`. */
export function fencedWrite<T>(
  store: CasStore<Fenced<T>>,
  key: string,
  token: number,
  body: T,
  maxAttempts = 10,
): FencedResult {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const current = store.get(key);
    if (current && token < current.value.fence) return "stale";
    if (store.putIf(key, { body, fence: token }, current?.version)) return "applied";
  }
  throw new Error(`fencedWrite: ${key} kept changing for ${maxAttempts} attempts`);
}

/** An in-memory CasStore, for tests and examples. */
export class MemoryCasStore<T> implements CasStore<T> {
  readonly #rows = new Map<string, Versioned<T>>();

  get(key: string): Versioned<T> | undefined {
    return this.#rows.get(key);
  }

  putIf(key: string, value: T, expected: number | undefined): boolean {
    const row = this.#rows.get(key);
    if (row?.version !== expected) return false;
    this.#rows.set(key, { value, version: (row?.version ?? 0) + 1 });
    return true;
  }
}

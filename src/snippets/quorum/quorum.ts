/**
 * Quorum arithmetic and a quorum register over N replicas, the way Cassandra's consistency
 * levels behave for one key:
 * - A write is sent to every live replica and succeeds when at least W of them are live.
 * - A read asks R live replicas and returns the value with the newest timestamp.
 * - When W + R > N, every read set shares a replica with every successful write set, so a read
 *   sees the latest acknowledged write. With W + R <= N it can miss it.
 */

/** Smallest majority of n voters: n / 2 + 1, rounded down. */
export function majority(n: number): number {
  if (!Number.isInteger(n) || n < 1) throw new RangeError("n must be a positive integer");
  return Math.floor(n / 2) + 1;
}

/** Members that can fail while a majority of n is still up. */
export function failuresTolerated(n: number): number {
  return n - majority(n);
}

/** Whether every read set of size r meets every write set of size w among n replicas. */
export function overlaps(n: number, w: number, r: number): boolean {
  return w + r > n;
}

export class Unavailable extends Error {
  constructor(
    readonly required: number,
    readonly alive: number,
  ) {
    super(`Cannot achieve consistency: required ${required}, alive ${alive}`);
  }
}

interface Cell<T> {
  readonly value: T;
  readonly ts: number;
}

/** One key replicated on `n` replicas, each up or down. */
export class QuorumRegister<T> {
  readonly #cells: (Cell<T> | undefined)[];
  readonly #up: boolean[];
  #clock = 0;

  constructor(readonly n: number) {
    majority(n);
    this.#cells = Array.from({ length: n }, () => undefined);
    this.#up = Array.from({ length: n }, () => true);
  }

  setUp(replica: number, up: boolean): void {
    this.#up[replica] = up;
  }

  #alive(): number[] {
    return this.#up.flatMap((up, index) => (up ? [index] : []));
  }

  /** Writes to every live replica; throws Unavailable when fewer than `w` are live. */
  write(value: T, w: number): readonly number[] {
    const alive = this.#alive();
    if (alive.length < w) throw new Unavailable(w, alive.length);
    const cell = { value, ts: ++this.#clock };
    for (const replica of alive) this.#cells[replica] = cell;
    return alive;
  }

  /**
   * Reads `r` live replicas, in `prefer` order first, and returns the newest value. Throws
   * Unavailable when fewer than `r` are live.
   */
  read(r: number, prefer: readonly number[] = []): T | undefined {
    const alive = this.#alive();
    if (alive.length < r) throw new Unavailable(r, alive.length);
    const order = [...prefer.filter((replica) => alive.includes(replica)), ...alive];
    const asked = [...new Set(order)].slice(0, r);
    let newest: Cell<T> | undefined;
    for (const replica of asked) {
      const cell = this.#cells[replica];
      if (cell && (!newest || cell.ts > newest.ts)) newest = cell;
    }
    return newest?.value;
  }
}

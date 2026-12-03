/**
 * Shuffle sharding of customers onto workers (sources in research/claims/shuffle-sharding.tsv):
 *
 * - Each customer gets a hand of `handSize` workers out of all of them, instead of one fixed
 *   shard. With n workers there are C(n, handSize) different hands, so two customers rarely get
 *   the same one.
 * - `dealHand` is stateless, like Route 53 Infima's SimpleSignatureShuffleSharder: the hand comes
 *   from a hash of the customer id and a seed, so any client can compute it. Keep the seed
 *   private to your service, so nobody can pick ids that land on a chosen hand.
 * - `assignHand` is stateful, like Infima's StatefulSearchingShuffleSharder: it remembers the
 *   hands it gave out and only gives a new one that shares at most `maxOverlap` workers with
 *   each of them. Infima searches exhaustively; this example tries hands in a seeded order.
 * - `tryHand` is the fault-tolerant client the pattern needs: it tries the workers of the hand
 *   in turn until one answers. A customer whose hand shares a worker with a broken one still
 *   gets an answer from its other workers.
 */

/** C(n, k): how many different hands of k workers n workers give. */
export function combinations(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  let result = 1n;
  for (let i = 0; i < k; i += 1) result = (result * BigInt(n - i)) / BigInt(i + 1);
  return result;
}

/** Every hand of k out of n workers (0 to n-1), in lexicographic order. */
export function allHands(n: number, k: number): number[][] {
  if (k === 0) return [[]];
  const hands: number[][] = [];
  for (let first = 0; first <= n - k; first += 1)
    for (const rest of allHands(n - first - 1, k - 1))
      hands.push([first, ...rest.map((worker) => worker + first + 1)]);
  return hands;
}

/**
 * For two customers with random hands of k out of n workers, the chance that they share
 * exactly j workers, for j = 0..k (hypergeometric).
 */
export function overlapProbabilities(n: number, k: number): number[] {
  const total = Number(combinations(n, k));
  return Array.from(
    { length: k + 1 },
    (_, j) => Number(combinations(k, j) * combinations(n - k, k - j)) / total,
  );
}

/**
 * The chance that every worker in one customer's random hand is also in the hand of at least
 * one of `heavy` other customers, all hands random k out of n. Kubernetes API Priority and
 * Fairness tabulates this for queues as the chance a mouse is squished by elephants.
 */
export function allSharedProbability(n: number, k: number, heavy: number): number {
  const handCount = Number(combinations(n, k));
  // Distribution of how many distinct workers the heavy customers' hands cover together.
  let covered = new Map<number, number>([[0, 1]]);
  for (let h = 0; h < heavy; h += 1) {
    const next = new Map<number, number>();
    for (const [union, chance] of covered)
      for (let fresh = 0; fresh <= k; fresh += 1) {
        const ways = combinations(n - union, fresh) * combinations(union, k - fresh);
        if (ways === 0n) continue;
        const total = union + fresh;
        next.set(total, (next.get(total) ?? 0) + (chance * Number(ways)) / handCount);
      }
    covered = next;
  }
  let result = 0;
  for (const [union, chance] of covered)
    result += (chance * Number(combinations(union, k))) / handCount;
  return result;
}

/** 32-bit FNV-1a of a string's UTF-8 bytes. */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** mulberry32: a small seeded generator, the same in the Go example. */
function generator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The customer's hand: `handSize` of `workers`, from a seeded shuffle keyed by the customer id.
 * The same id and seed always give the same hand.
 */
export function dealHand<T>(
  customerId: string,
  workers: readonly T[],
  handSize: number,
  seed: string,
): T[] {
  if (handSize > workers.length) throw new RangeError("handSize is larger than the fleet");
  const next = generator(fnv1a32(`${seed}:${customerId}`));
  const deck = [...workers];
  for (let i = 0; i < handSize; i += 1) {
    const j = i + Math.floor(next() * (deck.length - i));
    [deck[i], deck[j]] = [deck[j] as T, deck[i] as T];
  }
  return deck.slice(0, handSize);
}

/** How many workers two hands share. */
export function overlap<T>(left: readonly T[], right: readonly T[]): number {
  return left.filter((worker) => right.includes(worker)).length;
}

/**
 * A new hand that shares at most `maxOverlap` workers with every hand in `given`, then records
 * it there. Tries up to `attempts` seeded hands and returns undefined when none fits.
 */
export function assignHand<T>(
  customerId: string,
  workers: readonly T[],
  handSize: number,
  maxOverlap: number,
  given: T[][],
  { seed, attempts = 1000 }: { readonly seed: string; readonly attempts?: number },
): T[] | undefined {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const hand = dealHand(`${customerId}#${attempt}`, workers, handSize, seed);
    if (given.every((other) => overlap(hand, other) <= maxOverlap)) {
      given.push(hand);
      return hand;
    }
  }
  return undefined;
}

export class ShardUnavailableError extends Error {
  constructor(readonly failures: readonly unknown[]) {
    super(`every worker in the hand failed (${failures.length} tries)`);
    this.name = "ShardUnavailableError";
  }
}

/**
 * Calls the workers of `hand` one after another, starting at `start` (rotate it to spread
 * load), until one answers. Throws ShardUnavailableError when every worker failed.
 */
export function tryHand<T, R>(
  hand: readonly T[],
  start: number,
  call: (worker: T) => R,
): { readonly worker: T; readonly result: R; readonly failures: number } {
  const failures: unknown[] = [];
  for (let i = 0; i < hand.length; i += 1) {
    const worker = hand[(start + i) % hand.length] as T;
    try {
      return { worker, result: call(worker), failures: failures.length };
    } catch (error) {
      failures.push(error);
    }
  }
  throw new ShardUnavailableError(failures);
}

/** `tryHand` for async calls, e.g. `callHand(hand, n, (url) => fetch(url, { signal }))`. */
export async function callHand<T, R>(
  hand: readonly T[],
  start: number,
  call: (worker: T) => Promise<R>,
): Promise<{ readonly worker: T; readonly result: R; readonly failures: number }> {
  const failures: unknown[] = [];
  for (let i = 0; i < hand.length; i += 1) {
    const worker = hand[(start + i) % hand.length] as T;
    try {
      return { worker, result: await call(worker), failures: failures.length };
    } catch (error) {
      failures.push(error);
    }
  }
  throw new ShardUnavailableError(failures);
}

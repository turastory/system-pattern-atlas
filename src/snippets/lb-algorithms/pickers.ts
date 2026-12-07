/**
 * Load balancing algorithms as pickers: each returns the index of the backend for the next
 * request, given what the balancer knows about the backends.
 *
 * - roundRobin: each backend in turn (nginx and Envoy default, AWS ALB default).
 * - leastRequest: the backend with the fewest requests in flight, scanning all of them (nginx
 *   least_conn counts active connections; Envoy LEAST_REQUEST with choice_count set to the host
 *   count).
 * - powerOfTwo: two backends at random, then the one with fewer in flight (nginx
 *   random two least_conn; Envoy LEAST_REQUEST with the default choice_count 2).
 * - HashRing: the same key to the same backend; adding a backend moves about 1/n of the keys
 *   (Envoy RING_HASH, nginx hash ... consistent), while hash mod n moves most of them.
 *
 * The entry's story runs these pickers; research/verify/lb-algorithms records nginx 1.30.8 and
 * Envoy 1.36.4 running the same algorithms.
 */

export type Random = () => number;

/** Each backend in turn. */
export function roundRobin(count: number): () => number {
  let next = 0;
  return () => {
    const index = next % count;
    next += 1;
    return index;
  };
}

/** The backend with the fewest requests in flight; ties go to a random one of them. */
export function leastRequest(inFlight: readonly number[], random: Random): number {
  const fewest = Math.min(...inFlight);
  const tied = inFlight.flatMap((value, index) => (value === fewest ? [index] : []));
  return tied[Math.floor(random() * tied.length)] ?? 0;
}

/** Two different backends at random, then the one with fewer in flight (the first on a tie). */
export function powerOfTwo(inFlight: readonly number[], random: Random): number {
  if (inFlight.length < 2) return 0;
  const first = Math.floor(random() * inFlight.length);
  const second = (first + 1 + Math.floor(random() * (inFlight.length - 1))) % inFlight.length;
  return (inFlight[second] ?? 0) < (inFlight[first] ?? 0) ? second : first;
}

/** Any backend, uniformly. */
export function randomPick(count: number, random: Random): number {
  return Math.floor(random() * count);
}

/** FNV-1a, 32 bits: a small, stable string hash. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  // Mix the bits so nearby keys ("k1", "k2") land far apart.
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b) >>> 0;
  hash ^= hash >>> 13;
  return hash >>> 0;
}

/** hash(key) mod n: even while n stays the same, but most keys move when n changes. */
export function moduloPick(key: string, nodes: readonly string[]): string {
  return nodes[fnv1a(key) % nodes.length] ?? "";
}

/** A consistent hash ring with `points` virtual nodes per backend. */
export class HashRing {
  private readonly ring: readonly { readonly at: number; readonly node: string }[];

  constructor(nodes: readonly string[], points = 160) {
    this.ring = nodes
      .flatMap((node) =>
        Array.from({ length: points }, (_, i) => ({ at: fnv1a(`${node}#${i}`), node })),
      )
      .sort((a, b) => a.at - b.at);
  }

  /** The first point clockwise from the key's hash. */
  pick(key: string): string {
    const at = fnv1a(key);
    let low = 0;
    let high = this.ring.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if ((this.ring[mid]?.at ?? 0) < at) low = mid + 1;
      else high = mid;
    }
    return (this.ring[low] ?? this.ring[0])?.node ?? "";
  }
}

/** Share of keys whose backend changes between two pickers. */
export function movedShare(
  keys: readonly string[],
  before: (key: string) => string,
  after: (key: string) => string,
): number {
  if (keys.length === 0) return 0;
  return keys.filter((key) => before(key) !== after(key)).length / keys.length;
}

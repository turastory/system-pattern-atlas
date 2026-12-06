/**
 * Four ways to pick the node that holds a key, and what each does when a node joins or leaves:
 *
 * - `moduloNode` takes hash(key) mod N. When N changes, most keys land on a different node.
 * - `HashRing` puts every node on a 32-bit ring at `vnodes` points and gives a key to the first
 *   point clockwise from hash(key). A new node takes only the keys just before its own points, so
 *   about 1/N of the keys move. More points per node even out the arcs each node owns.
 * - `jumpHash` (Lamping and Veach, 2014) computes a bucket number from a 64-bit key with no table.
 *   Buckets are numbered 0..n-1, so it fits numbered shards rather than named servers.
 * - `assignBounded` walks the ring like `HashRing` but skips a node already at its capacity,
 *   ceil(factor x average load), the consistent hashing with bounded loads of Mirrokni, Thorup and
 *   Zadimoghaddam.
 *
 * The recorded consistent-hashing runs on this page call this file with 100,000 keys.
 */

/** FNV-1a over the UTF-16 code units, then the murmur3 finalizer so close strings spread out. */
export function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** hash(key) mod N: even while N stays the same, reshuffled when it changes. */
export function moduloNode(key: string, nodes: readonly string[]): string {
  return nodes[hash32(key) % nodes.length]!;
}

interface Point {
  readonly position: number;
  readonly node: string;
}

export class HashRing {
  private points: Point[] = [];
  /** Points per node; Dynamo calls them virtual nodes or tokens. */
  readonly vnodes: number;

  constructor(nodes: readonly string[], vnodes: number) {
    this.vnodes = vnodes;
    for (const node of nodes) this.add(node);
  }

  add(node: string): void {
    for (let i = 0; i < this.vnodes; i++)
      this.points.push({ position: hash32(`${node}#${i}`), node });
    this.points.sort((a, b) => a.position - b.position || a.node.localeCompare(b.node));
  }

  remove(node: string): void {
    this.points = this.points.filter((point) => point.node !== node);
  }

  /** Every point, in ring order, for drawing. */
  get positions(): readonly Point[] {
    return this.points;
  }

  /** Index of the first point at or after `position`, wrapping past the top of the ring. */
  private firstAt(position: number): number {
    let low = 0;
    let high = this.points.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.points[mid]!.position < position) low = mid + 1;
      else high = mid;
    }
    return low === this.points.length ? 0 : low;
  }

  nodeFor(key: string): string {
    return this.points[this.firstAt(hash32(key))]!.node;
  }

  /** Distinct nodes clockwise from the key, the order a preference list or a full node walks. */
  *successors(key: string): Generator<string> {
    const seen = new Set<string>();
    const start = this.firstAt(hash32(key));
    for (let i = 0; i < this.points.length && seen.size < this.nodeCount; i++) {
      const node = this.points[(start + i) % this.points.length]!.node;
      if (seen.has(node)) continue;
      seen.add(node);
      yield node;
    }
  }

  get nodeCount(): number {
    return this.points.length / this.vnodes;
  }
}

/** A 64-bit key for jumpHash from two 32-bit hashes of the text. */
export function key64(text: string): bigint {
  return (BigInt(hash32(text)) << 32n) | BigInt(hash32(`~${text}`));
}

const MASK64 = (1n << 64n) - 1n;

/** Jump consistent hash: the bucket in [0, buckets) for `key`, as in the paper's C++ code. */
export function jumpHash(key: bigint, buckets: number): number {
  let b = -1;
  let j = 0;
  let k = key & MASK64;
  while (j < buckets) {
    b = j;
    k = (k * 2862933555777941757n + 1n) & MASK64;
    j = Math.floor((b + 1) * (2 ** 31 / Number((k >> 33n) + 1n)));
  }
  return b;
}

export interface BoundedResult {
  /** Requests per node. */
  readonly load: ReadonlyMap<string, number>;
  /** Requests that went past their first node because it was full. */
  readonly displaced: number;
}

/**
 * Places requests one at a time. Each goes to the first node clockwise from its key whose load is
 * below ceil(factor x (placed + 1) / nodes). factor 1.25 means no node holds more than 125% of
 * the average.
 */
export function assignBounded(
  ring: HashRing,
  keys: readonly string[],
  factor: number,
): BoundedResult {
  const load = new Map<string, number>();
  let displaced = 0;
  keys.forEach((key, placed) => {
    const capacity = Math.ceil((factor * (placed + 1)) / ring.nodeCount);
    let first = true;
    for (const node of ring.successors(key)) {
      if ((load.get(node) ?? 0) < capacity) {
        load.set(node, (load.get(node) ?? 0) + 1);
        if (!first) displaced++;
        return;
      }
      first = false;
    }
  });
  return { load, displaced };
}

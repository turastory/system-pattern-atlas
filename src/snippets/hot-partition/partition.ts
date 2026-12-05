/**
 * Partition keys, per-partition limits, and write sharding with key suffixes.
 *
 * - Hash partitioning sends every request for one key to one partition, so a popular key can
 *   push that partition past its limit while the others stay idle.
 * - Each partition has its own throughput limit (DynamoDB: 3,000 read units and 1,000 write
 *   units per second). Adaptive capacity can raise a hot partition's limit as long as the
 *   table's total traffic stays within the table's capacity and the partition's maximum.
 * - Write sharding spreads one hot key over `suffixes` keys (`key#0` .. `key#n-1`). Writes pick
 *   a random suffix, or one calculated from an attribute so a single item can still be read
 *   directly; reading everything for the key means reading every suffix and merging.
 */

/** 32-bit FNV-1a hash of a string's UTF-16 code units. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** The partition a key lives on under hash partitioning. */
export function partitionOf(key: string, partitions: number): number {
  return fnv1a(key) % partitions;
}

/** A write key for `key` with a random suffix out of `suffixes`. */
export function randomShardKey(key: string, suffixes: number, random: () => number): string {
  return `${key}#${Math.floor(random() * suffixes)}`;
}

/** A write key whose suffix comes from `attribute`, so readers can compute it again. */
export function calculatedShardKey(key: string, attribute: string, suffixes: number): string {
  return `${key}#${fnv1a(attribute) % suffixes}`;
}

/** Every key a reader must query, and merge, to see all of `key`'s items. */
export function allShardKeys(key: string, suffixes: number): string[] {
  return Array.from({ length: suffixes }, (_, index) => `${key}#${index}`);
}

export interface AdaptiveCapacity {
  /** The table's capacity per second: total traffic must stay within it. */
  readonly tableLimit: number;
  /** The most one partition can serve per second, however it is adapted. */
  readonly partitionMax: number;
}

/**
 * Per-partition limits after adaptive capacity: a partition whose demand is over its base
 * limit gets a limit equal to its demand, capped at `partitionMax`, when the table's total
 * demand is within `tableLimit`. Otherwise every partition keeps its base limit.
 */
export function adaptiveLimits(
  base: number,
  demand: readonly number[],
  { tableLimit, partitionMax }: AdaptiveCapacity,
): number[] {
  const total = demand.reduce((sum, value) => sum + value, 0);
  if (total > tableLimit) return demand.map(() => base);
  return demand.map((value) => Math.max(base, Math.min(partitionMax, value)));
}

/**
 * A token bucket per partition. Each refills at its limit per second and holds at most
 * `burstMs` worth of it; a request that finds no token is throttled.
 */
export class PartitionLimiter {
  private readonly tokens: number[];
  private readonly limits: number[];
  private last = 0;

  constructor(
    partitions: number,
    limitPerSecond: number,
    private readonly burstMs = 200,
  ) {
    this.limits = Array.from({ length: partitions }, () => limitPerSecond);
    this.tokens = this.limits.map((limit) => (limit * burstMs) / 1000);
  }

  limit(partition: number): number {
    return this.limits[partition] ?? 0;
  }

  setLimits(limits: readonly number[]): void {
    limits.forEach((limit, partition) => {
      this.limits[partition] = limit;
    });
  }

  /** Takes a token from `partition` at `nowMs`; false means the request is throttled. */
  tryAcquire(partition: number, nowMs: number): boolean {
    this.refill(nowMs);
    const tokens = this.tokens[partition] ?? 0;
    if (tokens < 1) return false;
    this.tokens[partition] = tokens - 1;
    return true;
  }

  private refill(nowMs: number): void {
    const elapsed = nowMs - this.last;
    if (elapsed <= 0) return;
    this.last = nowMs;
    this.limits.forEach((limit, partition) => {
      const cap = (limit * this.burstMs) / 1000;
      this.tokens[partition] = Math.min(
        cap,
        (this.tokens[partition] ?? 0) + (limit * elapsed) / 1000,
      );
    });
  }
}

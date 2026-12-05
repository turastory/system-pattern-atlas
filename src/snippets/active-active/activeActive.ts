/**
 * Two checks for an active-active setup, where every side takes traffic all the time.
 *
 * 1. Capacity: when a side stops, its share moves to the others. Each side's utilization must
 *    stay low enough that the survivors stay under 1 (their capacity). With N equal sides and one
 *    loss tolerated, that is (N - 1) / N: half for two sides, two thirds for three.
 * 2. Writes: two sides that accept writes to the same key at the same time conflict. Giving every
 *    key one home side, and sending its writes there, avoids the conflict (AWS calls this
 *    "write partitioned").
 *    https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html
 *
 * research/verify/active-active/run.mjs uses both against nginx and two PostgreSQL 17 servers.
 */

/** Utilization of each surviving side when `lost` sides stop and their load spreads evenly. */
export function survivorUtilization(utilizations: readonly number[], lost: number): number {
  const left = utilizations.length - lost;
  if (left <= 0) return Number.POSITIVE_INFINITY;
  return utilizations.reduce((sum, value) => sum + value, 0) / left;
}

/** The highest utilization N equal sides may run at and still survive losing `tolerated`. */
export function maxSafeUtilization(sides: number, tolerated = 1): number {
  if (sides <= tolerated) return 0;
  return (sides - tolerated) / sides;
}

/** FNV-1a, 32 bit: a stable hash, so a key keeps its home across processes and restarts. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

/** The side that owns writes to `key`. Every writer must use the same `sides` list and order. */
export function homeSide<T>(key: string, sides: readonly T[]): T {
  const side = sides[fnv1a(key) % sides.length];
  if (side === undefined) throw new Error("no sides");
  return side;
}

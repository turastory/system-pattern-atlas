/**
 * State-based CRDTs and the two registers they are compared with. Every value is immutable: an
 * update returns a new state, and `merge(a, b)` returns the state a replica holds after receiving
 * b. For the CRDTs (GCounter, PNCounter, ORSet) merge is commutative, associative and idempotent,
 * so replicas that received the same states in any order, any number of times, hold the same value.
 */

export type ReplicaId = string;

// Last writer wins register: the write with the larger (timestamp, replica) stays.

export interface LwwRegister<T> {
  readonly value: T;
  readonly at: number;
  readonly replica: ReplicaId;
}

export function lwwWrite<T>(value: T, at: number, replica: ReplicaId): LwwRegister<T> {
  return { value, at, replica };
}

export function lwwMerge<T>(a: LwwRegister<T>, b: LwwRegister<T>): LwwRegister<T> {
  if (a.at !== b.at) return a.at > b.at ? a : b;
  return a.replica >= b.replica ? a : b;
}

// Multi-value register: concurrent writes are all kept as siblings, each with a version vector.

export type VersionVector = Readonly<Record<ReplicaId, number>>;

export interface Version<T> {
  readonly value: T;
  readonly clock: VersionVector;
}

export type MvRegister<T> = readonly Version<T>[];

function dominates(a: VersionVector, b: VersionVector): boolean {
  return Object.entries(b).every(([id, n]) => (a[id] ?? 0) >= n);
}

/** A write that has seen every current sibling: it replaces them all. */
export function mvWrite<T>(register: MvRegister<T>, value: T, replica: ReplicaId): MvRegister<T> {
  const clock: Record<ReplicaId, number> = {};
  for (const version of register)
    for (const [id, n] of Object.entries(version.clock)) clock[id] = Math.max(clock[id] ?? 0, n);
  clock[replica] = (clock[replica] ?? 0) + 1;
  return [{ value, clock }];
}

/** Keeps every version that no other version has seen. */
export function mvMerge<T>(a: MvRegister<T>, b: MvRegister<T>): MvRegister<T> {
  const all = [...a, ...b];
  const kept: Version<T>[] = [];
  for (const version of all) {
    const seen = all.some(
      (other) =>
        other !== version &&
        dominates(other.clock, version.clock) &&
        !dominates(version.clock, other.clock),
    );
    const duplicate = kept.some(
      (item) => dominates(item.clock, version.clock) && dominates(version.clock, item.clock),
    );
    if (!seen && !duplicate) kept.push(version);
  }
  return kept;
}

// Grow-only counter: one entry per replica, merged by the larger count per entry.

export type GCounter = Readonly<Record<ReplicaId, number>>;

export function gIncrement(counter: GCounter, replica: ReplicaId, by = 1): GCounter {
  if (by < 0) throw new Error("a GCounter only grows");
  return { ...counter, [replica]: (counter[replica] ?? 0) + by };
}

export function gValue(counter: GCounter): number {
  return Object.values(counter).reduce((sum, n) => sum + n, 0);
}

export function gMerge(a: GCounter, b: GCounter): GCounter {
  const merged: Record<ReplicaId, number> = { ...a };
  for (const [id, n] of Object.entries(b)) merged[id] = Math.max(merged[id] ?? 0, n);
  return merged;
}

// Positive-negative counter: increments and decrements in two grow-only counters.

export interface PNCounter {
  readonly p: GCounter;
  readonly n: GCounter;
}

export function pnAdd(counter: PNCounter, replica: ReplicaId, by: number): PNCounter {
  return by >= 0
    ? { p: gIncrement(counter.p, replica, by), n: counter.n }
    : { p: counter.p, n: gIncrement(counter.n, replica, -by) };
}

export function pnValue(counter: PNCounter): number {
  return gValue(counter.p) - gValue(counter.n);
}

export function pnMerge(a: PNCounter, b: PNCounter): PNCounter {
  return { p: gMerge(a.p, b.p), n: gMerge(a.n, b.n) };
}

// Observed-remove set (add wins): each add gets a unique tag, a remove deletes the tags it saw.

export interface ORSet<T> {
  readonly adds: readonly { readonly element: T; readonly tag: string }[];
  /** Tags of removed adds (tombstones). */
  readonly removed: readonly string[];
}

export function orAdd<T>(set: ORSet<T>, element: T, tag: string): ORSet<T> {
  return { adds: [...set.adds, { element, tag }], removed: set.removed };
}

/** Removes the adds of `element` this replica has seen; an add it hasn't seen survives. */
export function orRemove<T>(set: ORSet<T>, element: T): ORSet<T> {
  const tags = set.adds.filter((add) => add.element === element).map((add) => add.tag);
  return { adds: set.adds, removed: [...new Set([...set.removed, ...tags])] };
}

export function orElements<T>(set: ORSet<T>): T[] {
  const removed = new Set(set.removed);
  return [...new Set(set.adds.filter((add) => !removed.has(add.tag)).map((add) => add.element))];
}

/** Union of adds and of tombstones, sorted by tag so both merge orders give equal states. */
export function orMerge<T>(a: ORSet<T>, b: ORSet<T>): ORSet<T> {
  const tags = new Set(a.adds.map((add) => add.tag));
  return {
    adds: [...a.adds, ...b.adds.filter((add) => !tags.has(add.tag))].sort((x, y) =>
      x.tag.localeCompare(y.tag),
    ),
    removed: [...new Set([...a.removed, ...b.removed])].sort(),
  };
}

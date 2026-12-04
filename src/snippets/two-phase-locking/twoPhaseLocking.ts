/**
 * A lock table that enforces two-phase locking: shared (S) and exclusive (X) locks per item,
 * the two phase rule (no new lock after the first release), and deadlock detection on the
 * waits-for graph. The rules follow Bernstein, Hadzilacos and Goodman, "Concurrency Control and
 * Recovery in Database Systems" (1987), chapter 3: a lock is granted only if no other
 * transaction holds a conflicting one; once a transaction has released a lock it may not obtain
 * any more; Strict 2PL releases all of a transaction's locks together when it commits or aborts.
 *
 * Databases do this for you (InnoDB SERIALIZABLE takes S locks for plain SELECTs and keeps every
 * lock until COMMIT); this file is the model behind the atlas stage, small enough to read.
 */

export type LockMode = "S" | "X";

/** Two locks on the same item conflict unless both are shared. */
export const compatible = (held: LockMode, requested: LockMode): boolean =>
  held === "S" && requested === "S";

export interface Holder {
  readonly tx: string;
  readonly mode: LockMode;
}

export type Grant =
  { readonly granted: true } | { readonly granted: false; readonly blockers: readonly string[] };

export class TwoPhaseRuleError extends Error {
  constructor(tx: string, item: string) {
    super(`${tx} already released a lock and may not lock ${item} (two phase rule)`);
  }
}

export class LockTable {
  private readonly holders = new Map<string, Holder[]>();
  /** Transactions that have released a lock: they are in their shrinking phase. */
  private readonly shrinking = new Set<string>();

  /**
   * `twoPhase: false` drops the two phase rule, so a transaction may lock again after a release.
   * That is plain locking, which is not enough for serializability; the atlas uses it to show why.
   */
  constructor(private readonly options: { readonly twoPhase: boolean } = { twoPhase: true }) {}

  /**
   * Grants `mode` on `item` to `tx`, or reports which transactions block it. A transaction that
   * already holds S and asks for X upgrades its lock when it is the only holder.
   */
  request(tx: string, item: string, mode: LockMode): Grant {
    const current = this.holders.get(item) ?? [];
    const own = current.find((holder) => holder.tx === tx);
    if (own && (own.mode === "X" || mode === "S")) return { granted: true };
    if (this.options.twoPhase && this.shrinking.has(tx)) throw new TwoPhaseRuleError(tx, item);
    const blockers = current
      .filter((holder) => holder.tx !== tx && !compatible(holder.mode, mode))
      .map((holder) => holder.tx);
    if (blockers.length > 0) return { granted: false, blockers };
    this.holders.set(item, [...current.filter((holder) => holder.tx !== tx), { tx, mode }]);
    return { granted: true };
  }

  /** Releases one lock; from now on `tx` may not obtain new locks. */
  release(tx: string, item: string): void {
    const rest = (this.holders.get(item) ?? []).filter((holder) => holder.tx !== tx);
    if (rest.length > 0) this.holders.set(item, rest);
    else this.holders.delete(item);
    this.shrinking.add(tx);
  }

  /** Strict 2PL: called at COMMIT or ROLLBACK, releases every lock of `tx` at once. */
  releaseAll(tx: string): void {
    for (const item of [...this.holders.keys()]) this.release(tx, item);
    this.shrinking.add(tx);
  }

  /** Who holds `item`, in the order the locks were granted. */
  holdersOf(item: string): readonly Holder[] {
    return this.holders.get(item) ?? [];
  }

  /** The items `tx` holds, with their modes. */
  locksOf(tx: string): readonly { readonly item: string; readonly mode: LockMode }[] {
    return [...this.holders.entries()].flatMap(([item, holders]) =>
      holders.filter((holder) => holder.tx === tx).map((holder) => ({ item, mode: holder.mode })),
    );
  }
}

/**
 * A cycle in the waits-for graph (`waitsFor[t]` lists the transactions `t` waits for), starting
 * at `from`, or null. A cycle means every transaction on it waits for itself: a deadlock.
 */
export function findCycle(
  waitsFor: Readonly<Record<string, readonly string[]>>,
  from: string,
): string[] | null {
  const path: string[] = [];
  const visit = (tx: string): string[] | null => {
    if (tx === from && path.length > 0) return [...path];
    if (path.includes(tx)) return null;
    path.push(tx);
    for (const next of waitsFor[tx] ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    path.pop();
    return null;
  };
  return visit(from);
}

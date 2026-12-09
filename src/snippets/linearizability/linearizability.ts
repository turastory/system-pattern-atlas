/**
 * A linearizability checker for one read/write register, the kind of check Jepsen's Knossos runs
 * on a recorded history. Each operation has the time the client invoked it and the time the
 * response arrived. The history is linearizable when the operations can be put in one order that
 * (1) keeps every operation that finished before another began in front of it (real-time order)
 * and (2) is a legal run of a single register: every read returns the latest write before it.
 *
 * Herlihy and Wing, "Linearizability: A Correctness Condition for Concurrent Objects" (1990).
 * https://cs.brown.edu/people/mph/HerlihyW90/p463-herlihy.pdf
 *
 * The search tries every operation that may go next (no unplaced operation responded before it
 * was invoked) and remembers dead ends by (placed set, register value). That is enough for the
 * short histories a test or an incident review records; long ones need a tool such as Knossos or
 * Porcupine.
 */

export interface Operation {
  readonly kind: "read" | "write";
  /** The value written, or the value the read returned. */
  readonly value: number;
  readonly invokedAt: number;
  readonly respondedAt: number;
}

export type Verdict =
  | {
      readonly linearizable: true;
      /** Indices into the history in linearization order. */
      readonly order: readonly number[];
    }
  | { readonly linearizable: false };

const MAX_OPERATIONS = 30;

/**
 * Checks a history of completed operations on one register that starts at `initial`.
 * Leave out reads that failed: they returned nothing, so they constrain nothing.
 */
export function checkLinearizable(history: readonly Operation[], initial: number): Verdict {
  if (history.length > MAX_OPERATIONS)
    throw new Error(`this search handles up to ${MAX_OPERATIONS} operations`);
  const dead = new Set<string>();
  const order: number[] = [];

  const search = (placed: number, value: number): boolean => {
    if (order.length === history.length) return true;
    const key = `${placed}:${value}`;
    if (dead.has(key)) return false;
    // An operation may go next only if no unplaced operation responded before it was invoked.
    let earliestResponse = Infinity;
    history.forEach((op, index) => {
      if (!(placed & (1 << index))) earliestResponse = Math.min(earliestResponse, op.respondedAt);
    });
    for (const [index, op] of history.entries()) {
      if (placed & (1 << index) || op.invokedAt > earliestResponse) continue;
      if (op.kind === "read" && op.value !== value) continue;
      order.push(index);
      if (search(placed | (1 << index), op.kind === "write" ? op.value : value)) return true;
      order.pop();
    }
    dead.add(key);
    return false;
  };

  return search(0, initial) ? { linearizable: true, order: [...order] } : { linearizable: false };
}

/**
 * Reads that missed a write which had already finished when the read began: the read returned
 * a value other than the one that write left, and no other write was in flight that could
 * explain it. These are the stale reads a replica serves after the primary acknowledged a commit.
 */
export function staleReads(history: readonly Operation[], initial: number): number[] {
  const writes = history.filter((op) => op.kind === "write");
  return history.flatMap((op, index) => {
    if (op.kind !== "read") return [];
    const finished = writes.filter((write) => write.respondedAt < op.invokedAt);
    const latest = finished.reduce<Operation | null>(
      (last, write) => (!last || write.respondedAt > last.respondedAt ? write : last),
      null,
    );
    const expected = latest ? latest.value : initial;
    // Writes that overlap the read, or started after the latest finished one, may also be seen.
    const possible = new Set([
      expected,
      ...writes
        .filter((write) => write.invokedAt < op.respondedAt && write !== latest)
        .filter((write) => !latest || write.respondedAt > latest.invokedAt)
        .map((write) => write.value),
    ]);
    return possible.has(op.value) ? [] : [index];
  });
}

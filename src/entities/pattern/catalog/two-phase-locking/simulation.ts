/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: x = 50, y = 50. T1 moves 10 from x to y under Strict 2PL; T2 reads x and y and sums.
 * - Event: T2's read of x waits on T1's X lock while T1's locks grow to x and y.
 * - Notice: T1 releases both locks only at COMMIT; T2 then reads 40 and 60 and sums 100.
 */

import { findCycle, LockTable, type LockMode } from "@/snippets/two-phase-locking/twoPhaseLocking";

/**
 * Two transactions on two items under a lock policy, one operation per tick. The lock rules come
 * from the TypeScript example (src/snippets/two-phase-locking/twoPhaseLocking.ts).
 *
 * - `early`: each lock is released right after its operation. This breaks the two phase rule.
 * - `basic`: Basic 2PL. A transaction releases all its locks right after it obtains its last one
 *   (its lock point), before it ends.
 * - `strict`: Strict 2PL. All locks are released together at COMMIT or ROLLBACK.
 *
 * Each tick the transaction whose turn it is runs its next operation; if it must wait for a lock,
 * the other transaction runs instead. When the other one is blocked too and the waits-for graph
 * has a cycle, the transaction whose request closed the cycle is rolled back (as InnoDB did in
 * research/verify/two-phase-locking: T2, the second UPDATE, got ERROR 1213).
 *
 * Model limits: a write sets the item's value in place and a rollback restores it. Reads of an
 * item written by a transaction that later rolls back make the reader roll back too (cascading
 * abort). Real measurements on mysql:8.4.13 and postgres:17.12 are in verifiedRuns.ts.
 */

export type Policy = "early" | "basic" | "strict";
export type Scenario = "transfer" | "deadlock";
export type TxName = "T1" | "T2";
export type Item = "x" | "y";

export interface SimulationParams {
  readonly policy: Policy;
  readonly scenario: Scenario;
  /** How T1 ends in the transfer scenario. */
  readonly t1End: "commit" | "rollback";
}

export const DEFAULT_PARAMS: SimulationParams = {
  policy: "strict",
  scenario: "transfer",
  t1End: "commit",
};

export const THUMBNAIL: SimulationParams = DEFAULT_PARAMS;

export const START = { x: 50, y: 50 } as const;

export type Op =
  | { readonly kind: "read"; readonly item: Item }
  | { readonly kind: "write"; readonly item: Item; readonly delta: number }
  | { readonly kind: "work" }
  | { readonly kind: "end"; readonly how: "commit" | "rollback" };

/** Operations of each transaction, and whose turn each tick is. */
export function script(params: SimulationParams): {
  readonly ops: Readonly<Record<TxName, readonly Op[]>>;
  readonly turns: readonly TxName[];
} {
  if (params.scenario === "deadlock") {
    return {
      ops: {
        T1: [
          { kind: "read", item: "x" },
          { kind: "write", item: "x", delta: -10 },
          { kind: "end", how: "commit" },
        ],
        T2: [
          { kind: "read", item: "x" },
          { kind: "write", item: "x", delta: 10 },
          { kind: "end", how: "commit" },
        ],
      },
      turns: ["T1", "T2", "T1", "T2"],
    };
  }
  return {
    ops: {
      T1: [
        { kind: "read", item: "x" },
        { kind: "write", item: "x", delta: -10 },
        { kind: "read", item: "y" },
        { kind: "write", item: "y", delta: 10 },
        { kind: "work" },
        { kind: "end", how: params.t1End },
      ],
      T2: [
        { kind: "read", item: "x" },
        { kind: "read", item: "y" },
        { kind: "end", how: "commit" },
      ],
    },
    turns: ["T1", "T1", "T2", "T2", "T1", "T2", "T2", "T1"],
  };
}

export type TxStatus = "active" | "committed" | "rolled-back";

export interface TxState {
  readonly status: TxStatus;
  /** Index of the next operation. */
  readonly next: number;
  readonly locks: readonly { readonly item: Item; readonly mode: LockMode }[];
  /** False once the transaction has released a lock. */
  readonly growing: boolean;
  readonly reads: Readonly<Partial<Record<Item, number>>>;
  /** The lock it is waiting for, if any. */
  readonly waiting: { readonly item: Item; readonly mode: LockMode; readonly for: TxName } | null;
  /** Ticks spent waiting so far. */
  readonly waited: number;
}

export type StepKind = Op["kind"] | "deadlock" | "cascade";

export interface Frame {
  readonly tick: number;
  /** Who ran this tick, and what. Null at tick 0. */
  readonly actor: TxName | null;
  readonly step: StepKind | null;
  readonly item: Item | null;
  readonly values: Readonly<Record<Item, number>>;
  readonly tx: Readonly<Record<TxName, TxState>>;
}

export type Outcome = "inconsistent" | "cascade" | "serializable" | "deadlock";

export interface Result {
  readonly frames: readonly Frame[];
  readonly outcome: Outcome;
  /** T2's x + y when it read both. */
  readonly sum: number | null;
  readonly victim: TxName | null;
}

const OTHER: Record<TxName, TxName> = { T1: "T2", T2: "T1" };
const NAMES: readonly TxName[] = ["T1", "T2"];

export function simulate(params: SimulationParams = DEFAULT_PARAMS): Result {
  const { ops, turns } = script(params);
  const table = new LockTable({ twoPhase: params.policy !== "early" });
  const values: Record<Item, number> = { ...START };
  /** Value before each transaction's first write of an item, for rollback. */
  const before: Record<TxName, Partial<Record<Item, number>>> = { T1: {}, T2: {} };
  /** Items each transaction read while another's uncommitted write was on them. */
  const dirtyFrom: Record<TxName, Set<TxName>> = { T1: new Set(), T2: new Set() };
  const wrote: Record<Item, TxName | null> = { x: null, y: null };
  const state: Record<TxName, { -readonly [K in keyof TxState]: TxState[K] }> = {
    T1: fresh(),
    T2: fresh(),
  };
  const frames: Frame[] = [];
  let victim: TxName | null = null;
  let cascaded = false;

  function fresh() {
    return {
      status: "active" as TxStatus,
      next: 0,
      locks: [] as TxState["locks"],
      growing: true,
      reads: {} as TxState["reads"],
      waiting: null as TxState["waiting"],
      waited: 0,
    };
  }

  const lastLockOp = (tx: TxName) =>
    ops[tx].findLastIndex((op) => op.kind === "read" || op.kind === "write");

  function snapshot(tick: number, actor: TxName | null, step: StepKind | null, item: Item | null) {
    for (const name of NAMES) {
      state[name].locks = table.locksOf(name) as TxState["locks"];
    }
    frames.push({
      tick,
      actor,
      step,
      item,
      values: { ...values },
      tx: { T1: { ...state.T1 }, T2: { ...state.T2 } },
    });
  }

  function finish(tx: TxName, how: "commit" | "rollback") {
    if (how === "rollback") {
      for (const [item, value] of Object.entries(before[tx]) as [Item, number][]) {
        values[item] = value;
        if (wrote[item] === tx) wrote[item] = null;
      }
    } else {
      for (const item of ["x", "y"] as const) if (wrote[item] === tx) wrote[item] = null;
    }
    table.releaseAll(tx);
    state[tx].status = how === "commit" ? "committed" : "rolled-back";
    state[tx].growing = false;
    state[tx].waiting = null;
  }

  /** Runs the next operation of `tx`; false when it has to wait. */
  function run(tx: TxName): { ran: boolean; step: StepKind; item: Item | null } {
    const op = ops[tx][state[tx].next] as Op;
    if (op.kind === "work") {
      state[tx].next += 1;
      return { ran: true, step: "work", item: null };
    }
    if (op.kind === "end") {
      finish(tx, op.how);
      state[tx].next += 1;
      return { ran: true, step: "end", item: null };
    }
    const mode: LockMode = op.kind === "read" ? "S" : "X";
    const grant = table.request(tx, op.item, mode);
    if (!grant.granted) {
      state[tx].waiting = { item: op.item, mode, for: grant.blockers[0] as TxName };
      return { ran: false, step: op.kind, item: op.item };
    }
    state[tx].waiting = null;
    if (op.kind === "read") {
      state[tx].reads = { ...state[tx].reads, [op.item]: values[op.item] };
      const writer = wrote[op.item];
      if (writer && writer !== tx) dirtyFrom[tx].add(writer);
    } else {
      if (!(op.item in before[tx])) before[tx][op.item] = values[op.item];
      values[op.item] += op.delta;
      wrote[op.item] = tx;
    }
    if (params.policy === "early") {
      table.release(tx, op.item);
      state[tx].growing = false;
    } else if (params.policy === "basic" && state[tx].next === lastLockOp(tx)) {
      table.releaseAll(tx);
      state[tx].growing = false;
    }
    state[tx].next += 1;
    return { ran: true, step: op.kind, item: op.item };
  }

  const active = (tx: TxName) => state[tx].status === "active" && state[tx].next < ops[tx].length;

  snapshot(0, null, null, null);
  for (let tick = 1; tick <= 20 && (active("T1") || active("T2")); tick += 1) {
    // A transaction that read another's uncommitted write rolls back with it.
    const reader = NAMES.find(
      (name) =>
        active(name) &&
        victim === null &&
        [...dirtyFrom[name]].some((writer) => state[writer].status === "rolled-back"),
    );
    if (reader) {
      cascaded = true;
      finish(reader, "rollback");
      snapshot(tick, reader, "cascade", null);
      continue;
    }
    // A wait ends once the blocking lock is gone, even before the waiter's next turn.
    for (const name of NAMES) {
      const waiting = state[name].waiting;
      if (waiting && !table.holdersOf(waiting.item).some((holder) => holder.tx === waiting.for))
        state[name].waiting = null;
    }
    const turn = turns[tick - 1] ?? NAMES.find(active) ?? "T1";
    const order = active(turn) ? [turn, OTHER[turn]] : [OTHER[turn]];
    let done: { tx: TxName; step: StepKind; item: Item | null } | null = null;
    for (const tx of order) {
      if (!active(tx)) continue;
      const result = run(tx);
      if (result.ran) {
        done = { tx, step: result.step, item: result.item };
        break;
      }
      const cycle = findCycle(
        Object.fromEntries(
          NAMES.map((name) => [name, state[name].waiting ? [state[name].waiting.for] : []]),
        ),
        tx,
      );
      if (cycle) {
        victim = tx;
        finish(tx, "rollback");
        done = { tx, step: "deadlock", item: result.item };
        break;
      }
    }
    for (const name of NAMES) if (state[name].waiting) state[name].waited += 1;
    snapshot(tick, done?.tx ?? null, done?.step ?? null, done?.item ?? null);
  }

  const reads = state.T2.reads;
  const sum = reads.x !== undefined && reads.y !== undefined ? reads.x + reads.y : null;
  const outcome: Outcome =
    victim !== null
      ? "deadlock"
      : cascaded
        ? "cascade"
        : sum !== null && sum !== START.x + START.y
          ? "inconsistent"
          : "serializable";
  return { frames, outcome, sum, victim };
}

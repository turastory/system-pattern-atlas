/**
 * One counter replicated on a few replicas, with a network partition that splits them. What a
 * replica does when its side of the partition has no majority is the CAP choice:
 * - "cp": answer only with a majority on its side (the minority side answers nothing).
 * - "ap-lww": answer from local state; on heal keep the state with the latest stamp, which drops
 *   the increments of the other side ("last writer wins" ignores some updates).
 * - "ap-merge": answer from local state; each replica counts its own increments and heal adds the
 *   counts up (a grow-only counter, a CRDT), so no acknowledged increment is lost.
 *
 * Messages inside one side arrive at once; messages across the partition are lost. Same model as
 * cap.go in this folder.
 *
 * Gilbert and Lynch, "Brewer's Conjecture and the Feasibility of Consistent, Available,
 * Partition-Tolerant Web Services" (2002):
 * https://www.comp.nus.edu.sg/~gilbert/pubs/BrewersConjecture-SigAct.pdf
 */

export type Mode = "cp" | "ap-lww" | "ap-merge";

interface Replica {
  value: number;
  stamp: number;
  origin: number;
  /** Increments per origin replica, used by "ap-merge". */
  counts: number[];
}

export class Cluster {
  private readonly side: number[];
  private readonly replicas: Replica[];

  constructor(
    size: number,
    private readonly mode: Mode,
  ) {
    this.side = Array.from({ length: size }, () => 0);
    this.replicas = Array.from({ length: size }, () => ({
      value: 0,
      stamp: 0,
      origin: 0,
      counts: Array.from({ length: size }, () => 0),
    }));
  }

  /** Splits the replicas into the given groups; replicas left out form one more group. */
  partition(...groups: readonly (readonly number[])[]): void {
    this.side.fill(groups.length);
    groups.forEach((members, group) => {
      for (const replica of members) this.side[replica] = group;
    });
  }

  /** Reconnects every replica and reconciles their states. */
  heal(): void {
    this.side.fill(0);
    this.sync(0);
  }

  /** Whether replica `r` reaches more than half of the replicas. */
  hasMajority(r: number): boolean {
    return 2 * this.reachable(r).length > this.replicas.length;
  }

  /** Adds one through replica `r` at time `now`. False when `r` doesn't answer. */
  increment(r: number, now: number): boolean {
    if (this.mode === "cp" && !this.hasMajority(r)) return false;
    const local = this.replicas[r]!;
    if (this.mode === "ap-merge") {
      local.counts[r]! += 1;
    } else {
      local.value += 1;
      local.stamp = now;
      local.origin = r;
    }
    this.sync(r);
    return true;
  }

  /** The value replica `r` answers with, or undefined when it doesn't answer. */
  read(r: number): number | undefined {
    if (this.mode === "cp" && !this.hasMajority(r)) return undefined;
    return this.valueOf(r);
  }

  private valueOf(r: number): number {
    const replica = this.replicas[r]!;
    if (this.mode !== "ap-merge") return replica.value;
    return replica.counts.reduce((sum, n) => sum + n, 0);
  }

  private reachable(r: number): number[] {
    return this.side.flatMap((side, i) => (side === this.side[r] ? [i] : []));
  }

  /** Makes every replica on `r`'s side hold the reconciled state of that side. */
  private sync(r: number): void {
    const side = this.reachable(r);
    let best = this.replicas[side[0]!]!;
    const counts = Array.from({ length: this.replicas.length }, () => 0);
    for (const i of side) {
      const s = this.replicas[i]!;
      if (s.stamp > best.stamp || (s.stamp === best.stamp && s.origin > best.origin)) best = s;
      s.counts.forEach((n, origin) => {
        counts[origin] = Math.max(counts[origin]!, n);
      });
    }
    const { value, stamp, origin } = best;
    for (const i of side) {
      const s = this.replicas[i]!;
      Object.assign(s, { value, stamp, origin });
      s.counts = [...counts];
    }
  }
}

/**
 * One request in a history. The requests don't overlap in time, so the only order a linearizable
 * counter may take is the order of the history.
 */
export interface Op {
  readonly kind: "inc" | "get";
  readonly replica: number;
  readonly answered: boolean;
  /** What a read returned. */
  readonly value?: number;
}

export interface Report {
  readonly requests: number;
  readonly answered: number;
  /** Answered increments. */
  readonly acked: number;
  /** Answered reads that missed an acknowledged increment. */
  readonly staleReads: number;
  /** Acknowledged increments missing from the final value. */
  readonly lost: number;
}

/**
 * Replays a history of non-overlapping requests against one sequential counter: every answered
 * read must return the number of increments acknowledged before it. `final` is the value all
 * replicas hold after the partition healed.
 */
export function check(history: readonly Op[], final: number): Report {
  let answered = 0;
  let acked = 0;
  let staleReads = 0;
  for (const op of history) {
    if (!op.answered) continue;
    answered += 1;
    if (op.kind === "inc") acked += 1;
    else if (op.value !== acked) staleReads += 1;
  }
  return { requests: history.length, answered, acked, staleReads, lost: acked - final };
}

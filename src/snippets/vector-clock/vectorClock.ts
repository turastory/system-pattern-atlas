/**
 * Vector clocks (Mattern 1988, Fidge 1988) and a key's versions in the style of Dynamo
 * (DeCandia et al., SOSP 2007). A clock holds one counter per node:
 * - a node increments its own entry for each event it stamps;
 * - a message, or the context a client read, carries the whole vector, and the receiver takes
 *   the entrywise maximum before incrementing.
 * u <= v when every entry of u is at most the same entry of v. Then a happened before b exactly
 * when C(a) < C(b), and two events are concurrent exactly when neither vector is <= the other.
 * https://vs.inf.ethz.ch/publ/papers/VirtTimeGlobStates.pdf
 *
 * The store keeps every version no other version descends from. A write carries the context of
 * the versions its client read: versions that context covers are replaced, the rest stay as
 * siblings for the client to merge. With `resolve: "last-write-wins"` it keeps only the version
 * with the latest timestamp instead, as a store without vector clocks would.
 * Dynamo bounds a clock's size: past a threshold it drops the pair updated longest ago
 * (`maxEntries`), and then a descendant can look concurrent.
 * https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf
 * The simulation on the page runs this code.
 */

export type VectorClock = Readonly<Record<string, number>>;

export type Order = "before" | "after" | "equal" | "concurrent";

/** How `a` relates to `b`. */
export function compare(a: VectorClock, b: VectorClock): Order {
  const nodes = new Set([...Object.keys(a), ...Object.keys(b)]);
  let less = false;
  let greater = false;
  for (const node of nodes) {
    const left = a[node] ?? 0;
    const right = b[node] ?? 0;
    if (left < right) less = true;
    if (left > right) greater = true;
  }
  if (less && greater) return "concurrent";
  if (less) return "before";
  return greater ? "after" : "equal";
}

/** The entrywise maximum. */
export function merge(...clocks: readonly VectorClock[]): VectorClock {
  const merged: Record<string, number> = {};
  for (const clock of clocks)
    for (const [node, counter] of Object.entries(clock))
      merged[node] = Math.max(merged[node] ?? 0, counter);
  return merged;
}

/** `clock` with `node`'s entry one higher. */
export function increment(clock: VectorClock, node: string): VectorClock {
  return { ...clock, [node]: (clock[node] ?? 0) + 1 };
}

export interface Version {
  readonly value: string;
  readonly clock: VectorClock;
  /** When each node last incremented its entry; truncation drops the oldest. */
  readonly touched: Readonly<Record<string, number>>;
  /** Wall-clock time of the write, used only by last write wins. */
  readonly timestamp: number;
}

/** What a client gets from a read: every sibling's value and their merged clock. */
export interface ReadResult {
  readonly values: readonly string[];
  readonly context: Pick<Version, "clock" | "touched">;
}

export interface StoreOptions {
  readonly resolve: "siblings" | "last-write-wins";
  /** Drop the entry updated longest ago once a clock has more entries than this. */
  readonly maxEntries?: number;
}

export const EMPTY_CONTEXT: ReadResult["context"] = { clock: {}, touched: {} };

export class VersionedStore {
  private kept: Version[] = [];

  constructor(private readonly options: StoreOptions) {}

  get versions(): readonly Version[] {
    return this.kept;
  }

  read(): ReadResult {
    return {
      values: this.kept.map((version) => version.value),
      context: {
        clock: merge(...this.kept.map((version) => version.clock)),
        touched: merge(...this.kept.map((version) => version.touched)),
      },
    };
  }

  /** A client's write through `node`, carrying the context it read. */
  write(value: string, context: ReadResult["context"], node: string, timestamp: number): Version {
    const version = this.truncate({
      value,
      clock: increment(context.clock, node),
      touched: { ...context.touched, [node]: timestamp },
      timestamp,
    });
    this.receive(version);
    return version;
  }

  /** A version arriving from another replica, or a local write. */
  receive(version: Version): void {
    if (this.options.resolve === "last-write-wins") {
      const latest = this.kept[0];
      if (!latest || version.timestamp >= latest.timestamp) this.kept = [version];
      return;
    }
    const covered = (order: Order) => order === "before" || order === "equal";
    if (this.kept.some((kept) => covered(compare(version.clock, kept.clock)))) return;
    this.kept = [
      ...this.kept.filter((kept) => !covered(compare(kept.clock, version.clock))),
      version,
    ];
  }

  private truncate(version: Version): Version {
    const limit = this.options.maxEntries;
    const nodes = Object.keys(version.clock);
    if (limit === undefined || nodes.length <= limit) return version;
    const dropped = nodes
      .toSorted((a, b) => (version.touched[a] ?? 0) - (version.touched[b] ?? 0))
      .slice(0, nodes.length - limit);
    const keep = (node: string) => !dropped.includes(node);
    return {
      ...version,
      clock: Object.fromEntries(Object.entries(version.clock).filter(([node]) => keep(node))),
      touched: Object.fromEntries(Object.entries(version.touched).filter(([node]) => keep(node))),
    };
  }
}

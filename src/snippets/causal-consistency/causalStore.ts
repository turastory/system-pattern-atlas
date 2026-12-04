/**
 * A causally consistent replicated key-value store in the style of COPS (Lloyd et al., SOSP 2011,
 * "Don't Settle for Eventual"). A client session remembers every write it read or wrote; a new
 * write carries that list as its dependencies. A replica that receives a write from another
 * replica holds it back until every dependency has been applied locally, so nobody sees a reply
 * before the post it answers. https://www.cs.cmu.edu/~dga/papers/cops-sosp2011.pdf
 *
 * Writes to the same key that don't depend on each other are concurrent; causal consistency
 * leaves their order open, so replicas that apply them in arrival order can disagree forever.
 * With `conflict: "last-writer-wins"` every replica keeps the write with the larger Lamport
 * timestamp (counter, then replica name), as COPS does by default, and they converge
 * (causal+ consistency).
 *
 * COPS checks only the nearest dependencies and real systems trim the list; this example keeps
 * the whole session history to stay short. The simulation on the page runs this code.
 */

export interface Stamp {
  /** Lamport counter: larger than every stamp the replica had seen when the write was made. */
  readonly counter: number;
  /** The replica that made the write; breaks ties between equal counters. */
  readonly replica: string;
}

export interface Write {
  readonly id: string;
  readonly key: string;
  readonly value: string;
  readonly stamp: Stamp;
  /** Ids of the writes this one causally depends on. */
  readonly deps: readonly string[];
}

/** Whether `a` was made after `b` in Lamport order. */
export function isLater(a: Stamp, b: Stamp): boolean {
  return a.counter !== b.counter ? a.counter > b.counter : a.replica > b.replica;
}

export type ConflictRule = "arrival-order" | "last-writer-wins";

export interface ReplicaOptions {
  /** Hold back a remote write until its dependencies are applied. Off: apply on arrival. */
  readonly checkDependencies: boolean;
  readonly conflict: ConflictRule;
}

/** What one client has read or written: the dependencies of its next write. */
export class Session {
  private readonly seen = new Set<string>();

  get context(): readonly string[] {
    return [...this.seen];
  }

  observe(write: Write): void {
    this.seen.add(write.id);
  }
}

export class Replica {
  private clock = 0;
  private readonly applied = new Set<string>();
  private readonly values = new Map<string, Write>();
  private held: Write[] = [];

  constructor(
    readonly name: string,
    private readonly options: ReplicaOptions,
  ) {}

  /** A client's write at this replica. It is applied here at once; send it to the others. */
  write(session: Session, id: string, key: string, value: string): Write {
    const write: Write = {
      id,
      key,
      value,
      stamp: { counter: this.clock + 1, replica: this.name },
      deps: session.context,
    };
    this.apply(write);
    session.observe(write);
    return write;
  }

  /** A write arriving from another replica. Returns the ids applied because of it, in order. */
  receive(write: Write): string[] {
    if (this.applied.has(write.id)) return [];
    if (this.options.checkDependencies && !this.ready(write)) {
      this.held.push(write);
      return [];
    }
    this.apply(write);
    const done = [write.id];
    // Applying one write may release held writes that depended on it, and those may release more.
    for (
      let next = this.held.find((item) => this.ready(item));
      next;
      next = this.held.find((item) => this.ready(item))
    ) {
      this.held = this.held.filter((item) => item !== next);
      this.apply(next);
      done.push(next.id);
    }
    return done;
  }

  /** The value a client reads here; the session now depends on it. */
  read(session: Session, key: string): Write | undefined {
    const write = this.values.get(key);
    if (write) session.observe(write);
    return write;
  }

  /** Writes received but held back until their dependencies arrive. */
  get waiting(): readonly Write[] {
    return this.held;
  }

  /** Whether a write and all its dependencies are applied here. */
  has(id: string): boolean {
    return this.applied.has(id);
  }

  private ready(write: Write): boolean {
    return write.deps.every((dep) => this.applied.has(dep));
  }

  private apply(write: Write): void {
    this.applied.add(write.id);
    this.clock = Math.max(this.clock, write.stamp.counter);
    const current = this.values.get(write.key);
    const keep =
      this.options.conflict === "last-writer-wins" &&
      current &&
      isLater(current.stamp, write.stamp);
    if (!keep) this.values.set(write.key, write);
  }
}

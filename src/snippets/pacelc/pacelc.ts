/**
 * Replays writes and reads on a leader and its followers in different regions while the network
 * is whole, to show the else-branch of PACELC: with no partition, a replicated store still trades
 * latency against consistency.
 * - The leader (replica 0) applies each write, then ships it to every follower.
 * - `acks` is how many followers must have applied a write before the client gets its answer:
 *   0 is asynchronous replication, all followers is synchronous, 1 is in between.
 * - A read asks the replicas in `readFrom` and takes the newest version any of them holds.
 *
 * A read is stale when it returns an older version than a write acknowledged before the read
 * began. Same model as pacelc.go in this folder.
 *
 * Abadi, "Consistency Tradeoffs in Modern Distributed Database System Design", IEEE Computer,
 * February 2012: https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf
 */

/** One-way delay in milliseconds from region `from` to region `to`; replica i is in region i. */
export type Delay = (from: number, to: number) => number;

/** The ELC choice. */
export interface Config {
  /** Followers that must apply a write before it is acknowledged. */
  readonly acks: number;
  /** Replicas a read asks. */
  readonly readFrom: readonly number[];
}

export interface Write {
  readonly version: number;
  readonly invokedAt: number;
  readonly ackedAt: number;
  /** Per replica. */
  readonly appliedAt: readonly number[];
}

export interface Read {
  readonly invokedAt: number;
  readonly respondedAt: number;
  readonly version: number;
  readonly stale: boolean;
}

/** Replays one configuration. Writes come from a client in the leader's region. */
export class Store {
  readonly writes: Write[] = [];

  constructor(
    private readonly size: number,
    private readonly config: Config,
    private readonly delay: Delay,
  ) {}

  /** Sends one write. Writes must come in time order; each replica applies them in order. */
  write(invokedAt: number): Write {
    const last = this.writes.at(-1)?.appliedAt ?? Array.from({ length: this.size }, () => 0);
    const appliedAt = [Math.max(invokedAt + this.delay(0, 0), last[0]!)];
    const acks: number[] = [];
    for (let f = 1; f < this.size; f += 1) {
      appliedAt[f] = Math.max(appliedAt[0]! + this.delay(0, f), last[f]!);
      acks.push(appliedAt[f]! + this.delay(f, 0));
    }
    let ready = appliedAt[0]!;
    if (this.config.acks > 0) {
      acks.sort((a, b) => a - b);
      ready = Math.max(ready, acks[this.config.acks - 1]!);
    }
    const write = {
      version: this.writes.length + 1,
      invokedAt,
      ackedAt: ready + this.delay(0, 0),
      appliedAt,
    };
    this.writes.push(write);
    return write;
  }

  /**
   * Sends one read from a client in region `from`. Call it after every write that could reach
   * the replicas first has been sent.
   */
  read(invokedAt: number, from: number): Read {
    let respondedAt = 0;
    let version = 0;
    for (const replica of this.config.readFrom) {
      const arrive = invokedAt + this.delay(from, replica);
      respondedAt = Math.max(respondedAt, arrive + this.delay(replica, from));
      for (const write of this.writes) {
        if (write.appliedAt[replica]! <= arrive) version = Math.max(version, write.version);
      }
    }
    const stale = this.writes.some(
      (write) => write.ackedAt <= invokedAt && write.version > version,
    );
    return { invokedAt, respondedAt, version, stale };
  }
}

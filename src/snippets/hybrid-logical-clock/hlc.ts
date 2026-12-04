/**
 * A hybrid logical clock (HLC) as in Kulkarni et al., "Logical Physical Clocks and Consistent
 * Snapshots in Globally Distributed Databases" (2014), Figure 5.
 * https://cse.buffalo.edu/tech-reports/2014-04.pdf
 *
 * A timestamp is (l, c). `l` is the largest physical time this node has read or heard of, so it
 * stays at or just above the node's own clock. `c` counts events that share the same `l`, so an
 * event that follows another (on the same node, or by receiving its message) always gets a
 * larger timestamp, even when the receiver's physical clock is behind the sender's.
 *
 * `maxOffset` is the largest clock difference the cluster tolerates. A message stamped more than
 * that ahead of the local physical clock is refused instead of dragging `l` along; the paper
 * ignores such messages and CockroachDB's UpdateAndCheckMaxOffset returns an error.
 * The simulation on the page runs this code.
 */

export interface HlcTimestamp {
  /** Largest physical time heard of, in the physical clock's unit. */
  readonly l: number;
  /** Events seen at this `l`. */
  readonly c: number;
}

/** Negative when `a` comes first, positive when `b` does, 0 when equal: `l` first, then `c`. */
export function compareHlc(a: HlcTimestamp, b: HlcTimestamp): number {
  return a.l - b.l || a.c - b.c;
}

export class ClockOffsetError extends Error {
  constructor(
    readonly aheadBy: number,
    readonly maxOffset: number,
  ) {
    super(`remote timestamp is ${aheadBy} ahead of the local clock (max offset ${maxOffset})`);
  }
}

export class HybridLogicalClock {
  private l = 0;
  private c = 0;

  /** `physicalNow` reads this node's own clock (for example `Date.now`). */
  constructor(
    private readonly physicalNow: () => number,
    private readonly maxOffset = Number.POSITIVE_INFINITY,
  ) {}

  /** Timestamp for a local event or a send: the message carries it. */
  now(): HlcTimestamp {
    const previous = this.l;
    this.l = Math.max(previous, this.physicalNow());
    this.c = this.l === previous ? this.c + 1 : 0;
    return { l: this.l, c: this.c };
  }

  /** Timestamp for receiving a message stamped `message`. Throws ClockOffsetError and keeps the clock as it was when `message.l` is too far ahead. */
  receive(message: HlcTimestamp): HlcTimestamp {
    const pt = this.physicalNow();
    if (message.l - pt > this.maxOffset) throw new ClockOffsetError(message.l - pt, this.maxOffset);
    const previous = this.l;
    this.l = Math.max(previous, message.l, pt);
    if (this.l === previous && this.l === message.l) this.c = Math.max(this.c, message.c) + 1;
    else if (this.l === previous) this.c += 1;
    else if (this.l === message.l) this.c = message.c + 1;
    else this.c = 0;
    return { l: this.l, c: this.c };
  }
}

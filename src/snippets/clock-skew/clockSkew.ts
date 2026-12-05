/**
 * Three places where a wall clock decides something, and the safer form of each.
 *
 * - lwwMerge: a last-write-wins register keeps the larger stamp. A writer whose clock is behind
 *   loses its newer write, so use it only where losing a concurrent write is acceptable.
 * - Lease: measure how long a lease has been held on a monotonic clock (performance.now in
 *   Node and browsers), never on Date.now, which jumps when the wall clock is stepped. Start
 *   the timer before asking for the lease and give up `marginMs` early for clock rate error.
 * - commitWait: TrueTime-style ordering. Take the latest possible time as the timestamp, then
 *   wait until the earliest possible time has passed it before making the write visible.
 */

export interface Stamped<T> {
  readonly value: T;
  /** The writer's clock when it wrote, in ms. */
  readonly stampMs: number;
  readonly writer: string;
}

/** The value a last-write-wins register keeps: the larger stamp, ties to the larger writer id. */
export function lwwMerge<T>(current: Stamped<T> | undefined, incoming: Stamped<T>): Stamped<T> {
  if (!current) return incoming;
  if (incoming.stampMs !== current.stampMs)
    return incoming.stampMs > current.stampMs ? incoming : current;
  return incoming.writer > current.writer ? incoming : current;
}

export class Lease {
  private startedAt: number | null = null;

  /**
   * @param now a monotonic clock in ms, e.g. `() => performance.now()`
   * @param durationMs the lease length the grantor promised
   * @param marginMs how much earlier to stop, covering rate error between the two clocks
   */
  constructor(
    private readonly now: () => number,
    private readonly durationMs: number,
    private readonly marginMs: number,
  ) {}

  /** Call just before sending the lease request: the grant can only start later. */
  requested(): void {
    this.startedAt = this.now();
  }

  isHeld(): boolean {
    if (this.startedAt === null) return false;
    return this.now() - this.startedAt < this.durationMs - this.marginMs;
  }

  release(): void {
    this.startedAt = null;
  }
}

/** A clock reading with its error bound: true time is between earliest and latest. */
export interface TimeInterval {
  readonly earliest: number;
  readonly latest: number;
}

/** The commit timestamp: the latest time it could be now. */
export function commitTimestamp(reading: TimeInterval): number {
  return reading.latest;
}

/** TrueTime's TT.after: true once `timestamp` has certainly passed. */
export function hasPassed(reading: TimeInterval, timestamp: number): boolean {
  return reading.earliest > timestamp;
}

/**
 * Picks a commit timestamp and waits until it has certainly passed. Any write that starts
 * after this returns gets a larger timestamp, if every node's interval holds true time.
 */
export async function commitWait(
  now: () => TimeInterval,
  sleep: (ms: number) => Promise<void>,
): Promise<number> {
  const timestamp = commitTimestamp(now());
  for (let reading = now(); !hasPassed(reading, timestamp); reading = now())
    await sleep(timestamp - reading.earliest + 1);
  return timestamp;
}

/**
 * A lease holder's own view of its lease, as the lease runs on this page use it:
 * - The server ends the lease ttlMs after it last received a renewal. The holder cannot see that
 *   moment, so it counts from when it sent the renewal, which is no later than when the server
 *   got it. Counting from when the reply arrived would add the reply's time in flight.
 * - It subtracts a margin for the server's clock running faster than its own, and stops acting
 *   as the holder once that local deadline passes, even while renewals are still in flight.
 * - It measures on a monotonic clock (performance.now()), never on the wall clock.
 * - It renews often enough that one late or lost renewal does not end the lease.
 */

export interface LeaseTiming {
  readonly ttlMs: number;
  readonly renewEveryMs: number;
  /** Subtracted from the local deadline for clock rate and scheduling slack. */
  readonly marginMs: number;
}

export function checkLeaseTiming({ ttlMs, renewEveryMs, marginMs }: LeaseTiming): void {
  if (!(renewEveryMs > 0)) throw new RangeError("renewEveryMs must be > 0");
  if (!(marginMs >= 0)) throw new RangeError("marginMs must be >= 0");
  if (!(renewEveryMs < ttlMs - marginMs))
    throw new RangeError("renewEveryMs must be shorter than ttlMs - marginMs");
}

/**
 * The longest network stall the lease survives wherever it starts: a stall that begins just as
 * a renewal is due leaves only the time until the previous renewal's expiry.
 */
export function toleratedStallMs({ ttlMs, renewEveryMs }: LeaseTiming): number {
  return ttlMs - renewEveryMs;
}

export class LeaseHolder {
  #lastSentAt = Number.NEGATIVE_INFINITY;

  constructor(private readonly timing: LeaseTiming) {
    checkLeaseTiming(timing);
  }

  /** Call when a renewal (or the grant) succeeds, with the time that request was sent. */
  renewed(sentAt: number): void {
    this.#lastSentAt = Math.max(this.#lastSentAt, sentAt);
  }

  /** Local deadline on the holder's monotonic clock. */
  validUntil(): number {
    return this.#lastSentAt + this.timing.ttlMs - this.timing.marginMs;
  }

  /** Act as the holder only while this is true; check it right before each guarded action. */
  isValid(now: number): boolean {
    return now < this.validUntil();
  }
}

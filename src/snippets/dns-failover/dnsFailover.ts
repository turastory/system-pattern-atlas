/**
 * DNS failover as Amazon Route 53 failover records answer, and when clients actually move.
 *
 * - chooseFailoverRecord(): with a health check on both records, Route 53 answers with the
 *   primary while it is healthy, with the secondary when only the secondary is healthy, and with
 *   the primary when both are unhealthy. Without a health check on the secondary, an unhealthy
 *   primary always sends queries to the secondary.
 * - ConsecutiveCheck: a health check changes status after `failureThreshold` checks in a row.
 * - cachedUntil(): a resolver that cached the old answer keeps it for the TTL, then asks the
 *   authoritative server again. Clients behind it move at the first expiry after the switch.
 * - worstCaseMoveMs(): detection (interval times threshold) plus one full TTL.
 *
 * https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/health-checks-how-route-53-chooses-records.html
 * https://www.rfc-editor.org/rfc/rfc1035.html (3.2.1: TTL is how long a record may be cached)
 * The entry's scenes check cachedUntil() against runs recorded with BIND 9.20 and Unbound 1.26
 * (research/verify/dns-failover).
 */

export type FailoverRecord = "primary" | "secondary";

/** `secondaryHealthy` is undefined when the secondary record has no health check. */
export function chooseFailoverRecord(
  primaryHealthy: boolean,
  secondaryHealthy?: boolean,
): FailoverRecord {
  if (primaryHealthy) return "primary";
  if (secondaryHealthy === undefined || secondaryHealthy) return "secondary";
  return "primary";
}

/** Health status that flips only after `threshold` results in a row disagree with it. */
export class ConsecutiveCheck {
  private healthy = true;
  private streak = 0;

  constructor(readonly threshold: number) {
    if (threshold < 1) throw new Error("threshold must be at least 1");
  }

  /** Records one check result and returns the status after it. */
  record(passed: boolean): boolean {
    if (passed === this.healthy) {
      this.streak = 0;
      return this.healthy;
    }
    this.streak += 1;
    if (this.streak >= this.threshold) {
      this.healthy = passed;
      this.streak = 0;
    }
    return this.healthy;
  }

  get isHealthy(): boolean {
    return this.healthy;
  }
}

/**
 * The time a resolver that first cached the record at `cachedAtMs` next asks for it at or after
 * `switchAtMs`: it refreshes every `ttlS` seconds while clients keep asking.
 */
export function cachedUntil(cachedAtMs: number, ttlS: number, switchAtMs: number): number {
  const ttlMs = ttlS * 1000;
  if (ttlMs <= 0) return switchAtMs;
  const periods = Math.max(0, Math.ceil((switchAtMs - cachedAtMs) / ttlMs));
  return cachedAtMs + periods * ttlMs;
}

/** Longest time from the failure until every resolver that honours the TTL has the new answer. */
export function worstCaseMoveMs(options: {
  readonly intervalS: number;
  readonly failureThreshold: number;
  readonly ttlS: number;
}): number {
  return (options.intervalS * options.failureThreshold + options.ttlS) * 1000;
}

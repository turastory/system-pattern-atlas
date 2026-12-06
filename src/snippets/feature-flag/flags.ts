// Feature flags evaluated inside a Node.js service, the same rules as flags.go. A Rule says
// whether a flag is on, for which users and for what share of the rest; a FlagClient keeps the
// last rules it fetched and evaluates them in memory, so a request never waits on the flag
// service and an outage of that service leaves the last known rules in force.
//
// The share is sticky: a user's bucket is a hash of the flag key, a salt and the user ID, so the
// same user gets the same answer on every request and every restart, and raising the percentage
// only adds users.
import { createHash } from "node:crypto";

/** A percentage is cut into this many buckets: 0.01 % each. */
export const BUCKETS = 10_000;

export interface Rule {
  /** false is the kill switch: off for everyone. */
  readonly enabled: boolean;
  /** Always on for these user IDs (targeting). */
  readonly users?: readonly string[];
  /** Share of the other users, 0 to 100. */
  readonly percent: number;
  /** Changing it reshuffles who is in the share. */
  readonly salt?: string;
}

/** The user's bucket in [0, BUCKETS) for one flag. It depends only on its arguments. */
export function bucket(flagKey: string, salt: string, userId: string): number {
  const digest = createHash("sha256").update(`${flagKey}.${salt}.${userId}`).digest();
  return digest.readUInt32BE(0) % BUCKETS;
}

/**
 * Evaluates the rule for one user. A request without a user ID gets no share: there is nothing
 * stable to hash, and a coin flip would change the answer on every request.
 */
export function isOn(rule: Rule, flagKey: string, userId: string): boolean {
  if (!rule.enabled) return false;
  if (rule.users?.includes(userId)) return true;
  if (userId === "") return false;
  return bucket(flagKey, rule.salt ?? "", userId) < (rule.percent * BUCKETS) / 100;
}

export type Fetch = (signal: AbortSignal) => Promise<Record<string, Rule>>;

/** Evaluates flags from the last rules it fetched. */
export class FlagClient {
  private rules: Record<string, Rule> | undefined;

  /** Fetches the rules once. On error it keeps the rules it already has and rethrows. */
  async refresh(fetch: Fetch, signal: AbortSignal = new AbortController().signal) {
    this.rules = await fetch(signal);
  }

  /**
   * Refreshes every `intervalMs` until `signal` aborts. A failed refresh goes to `onError`
   * and the previous rules stay in force.
   */
  poll(fetch: Fetch, intervalMs: number, signal: AbortSignal, onError?: (error: unknown) => void) {
    const timer = setInterval(() => {
      this.refresh(fetch, signal).catch((error: unknown) => onError?.(error));
    }, intervalMs);
    signal.addEventListener("abort", () => clearInterval(timer), { once: true });
  }

  /**
   * Evaluates `flagKey` for `userId` in memory. An unknown flag, or no rules yet, gives
   * `fallback`: the value the code would run with if the flag service had never answered.
   */
  isOn(flagKey: string, userId: string, fallback: boolean): boolean {
    const rule = this.rules?.[flagKey];
    return rule ? isOn(rule, flagKey, userId) : fallback;
  }
}

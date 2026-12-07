/*
 * Backoff policies as strategies. A policy is a function type: it takes the retry number and
 * returns how long to wait. The config names a policy; the registry builds it once, and the retry
 * loop only calls the function it was given. Adding a policy adds one builder and its tests; the
 * retry loop and the other policies stay as they are.
 */

/** Wait in milliseconds before retry number `attempt` (1 for the first retry). */
export type BackoffPolicy = (attempt: number) => number;

/** The retry section of the service config. */
export interface BackoffConfig {
  readonly policy: string;
  readonly baseMs: number;
  readonly maxMs: number;
  readonly stepMs?: number;
  readonly factor?: number;
}

type Builder = (config: BackoffConfig) => BackoffPolicy;

const positive = (value: number | undefined, what: string): number => {
  if (value === undefined || value <= 0) throw new Error(`${what} must be positive`);
  return value;
};

/** Policy name in the config to the code that checks the config and builds the policy. */
export const POLICIES: Readonly<Record<string, Builder>> = {
  constant: ({ baseMs }) => {
    positive(baseMs, "constant: baseMs");
    return () => baseMs;
  },
  linear: ({ baseMs, stepMs, maxMs }) => {
    const step = positive(stepMs, "linear: stepMs");
    positive(baseMs, "linear: baseMs");
    return (attempt) => Math.min(baseMs + (attempt - 1) * step, maxMs);
  },
  exponential: ({ baseMs, factor, maxMs }) => {
    positive(baseMs, "exponential: baseMs");
    if (factor === undefined || factor < 2)
      throw new Error("exponential: factor must be at least 2");
    return (attempt) => Math.min(baseMs * factor ** (attempt - 1), maxMs);
  },
};

/** Builds the policy the config names; an unknown name fails here, at startup. */
export function policyFromConfig(config: BackoffConfig): BackoffPolicy {
  const build = POLICIES[config.policy];
  if (!build) throw new Error(`unknown backoff policy "${config.policy}"`);
  if (config.maxMs < config.baseMs)
    throw new Error(`${config.policy}: maxMs must be at least baseMs`);
  return build(config);
}

/** Calls `op` up to `attempts` times and waits between calls as `policy` says. */
export async function retry<T>(
  op: () => Promise<T>,
  attempts: number,
  policy: BackoffPolicy,
  sleep: (ms: number) => Promise<void>,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(policy(attempt));
    try {
      return await op();
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

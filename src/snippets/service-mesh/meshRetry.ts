/**
 * What a sidecar's retry policy does to the calls an app makes, and what stacking retry layers
 * does to the server behind them. The page's scenes run this code.
 *
 * A layer is one place that retries: the app's own client, the caller's sidecar, a gateway.
 * Every layer runs its retries for each attempt the layer above sends, so a call that keeps
 * failing reaches the server (1 + r1) * (1 + r2) * ... times.
 */

export interface RetryPolicy {
  /** Extra attempts after the first (Envoy's num_retries). */
  readonly numRetries: number;
  /** Statuses worth another attempt; Envoy's retry_on 5xx is every status from 500 to 599. */
  readonly retryOn: (status: number) => boolean;
}

export const RETRY_ON_5XX = (status: number): boolean => status >= 500 && status <= 599;

export interface Outcome {
  readonly status: number;
  readonly attempts: number;
}

/** Sends once, then again while the answer is retryable and retries remain. */
export function withRetries(policy: RetryPolicy, send: () => number): Outcome {
  let status = send();
  let attempts = 1;
  while (policy.retryOn(status) && attempts <= policy.numRetries) {
    status = send();
    attempts++;
  }
  return { status, attempts };
}

/**
 * One call through retry layers, outermost first (app, then sidecar). `server` answers each
 * attempt that reaches it; the result counts the attempts at every layer.
 */
export function callThrough(
  layers: readonly RetryPolicy[],
  server: () => number,
): {
  readonly status: number;
  readonly attemptsPerLayer: readonly number[];
  readonly atServer: number;
} {
  const attemptsPerLayer = layers.map(() => 0);
  let atServer = 0;
  const run = (depth: number): number => {
    const policy = layers[depth];
    if (!policy) {
      atServer++;
      return server();
    }
    const { status, attempts } = withRetries(policy, () => run(depth + 1));
    attemptsPerLayer[depth] = (attemptsPerLayer[depth] ?? 0) + attempts;
    return status;
  };
  const status = run(0);
  return { status, attemptsPerLayer, atServer };
}

/** Attempts a call that always fails sends to the server: the product of (1 + retries). */
export const worstCaseAttempts = (layers: readonly RetryPolicy[]): number =>
  layers.reduce((product, policy) => product * (1 + policy.numRetries), 1);

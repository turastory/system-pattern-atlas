/*
 * Compensating a trip booking workflow: each step (book a flight, a hotel, a car) commits in its
 * own service, so a failure later on can't roll them back. The workflow undoes them with
 * compensations: new operations with the opposite business effect (cancel the booking, refund
 * minus the fee), run from an append-only progress log.
 *
 * Rules this file follows:
 * - Log a step as "started" before calling it. A step that timed out stays "started": it may or
 *   may not have run, so it is compensated too, and its compensation must be a no-op when the
 *   step never ran.
 * - Compensate newest first, or all at once when the steps don't depend on each other.
 * - A compensation can't be abandoned: retry it until it succeeds, with a capped backoff. Every
 *   attempt carries the same idempotency key, so a retry after a lost reply changes nothing.
 * - Log "compensated" after each success, so a restarted workflow resumes where it stopped.
 * - An error that retrying can't fix stops the workflow for a person, with the step and cause.
 */

export type StepStatus = "started" | "done" | "failed" | "compensated";

export interface LogEntry {
  readonly step: string;
  readonly status: StepStatus;
}

/**
 * Steps whose effect may exist and has not been compensated yet, newest first. "failed" means
 * the service answered that it did nothing, so there is nothing to undo. With
 * `includeStarted: false`, only steps that answered "done" are compensated.
 */
export function pendingCompensations(
  log: readonly LogEntry[],
  { includeStarted = true }: { readonly includeStarted?: boolean } = {},
): string[] {
  const latest = new Map<string, StepStatus>();
  for (const entry of log) latest.set(entry.step, entry.status);
  return [...latest]
    .filter(([, status]) => status === "done" || (includeStarted && status === "started"))
    .map(([step]) => step)
    .toReversed();
}

/** The same key on every attempt of one compensation, so the service applies it once. */
export function compensationKey(workflowId: string, step: string): string {
  return `${workflowId}/${step}/compensate`;
}

export interface Backoff {
  readonly initialMs: number;
  readonly maxMs: number;
}

/** Wait before retry `attempt` (1 for the first retry): doubling from initialMs, capped. */
export function backoffDelay(attempt: number, { initialMs, maxMs }: Backoff): number {
  return Math.min(maxMs, initialMs * 2 ** Math.max(0, attempt - 1));
}

/** A compensation failed with an error that retrying won't fix: a person must finish it. */
export class CompensationStuckError extends Error {
  constructor(
    readonly workflowId: string,
    readonly step: string,
    override readonly cause: unknown,
  ) {
    super(`compensation of ${step} in ${workflowId} needs a person: ${String(cause)}`);
    this.name = "CompensationStuckError";
  }
}

export interface CompensateOptions {
  readonly workflowId: string;
  /** The progress log as stored, read again after a restart. */
  readonly log: readonly LogEntry[];
  /** Appends to the durable log; resolves once the entry is stored. */
  readonly append: (entry: LogEntry) => Promise<void>;
  /** One compensation per step, called with the idempotency key. */
  readonly handlers: Readonly<Record<string, (idempotencyKey: string) => Promise<void>>>;
  readonly includeStarted?: boolean;
  /** Run independent compensations at once instead of newest first. */
  readonly parallel?: boolean;
  readonly backoff?: Backoff;
  /** Errors worth retrying; anything else stops the workflow for a person. */
  readonly isRetryable?: (error: unknown) => boolean;
  readonly sleep?: (ms: number) => Promise<void>;
}

/** Compensates every pending step and returns them, newest first. */
export async function compensate({
  workflowId,
  log,
  append,
  handlers,
  includeStarted = true,
  parallel = false,
  backoff = { initialMs: 400, maxMs: 30_000 },
  isRetryable = () => true,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}: CompensateOptions): Promise<string[]> {
  const pending = pendingCompensations(log, { includeStarted });

  const undo = async (step: string) => {
    const handler = handlers[step];
    if (!handler) throw new CompensationStuckError(workflowId, step, "no compensation defined");
    const key = compensationKey(workflowId, step);
    for (let attempt = 0; ; attempt += 1) {
      if (attempt > 0) await sleep(backoffDelay(attempt, backoff));
      try {
        await handler(key);
        break;
      } catch (error) {
        if (!isRetryable(error)) throw new CompensationStuckError(workflowId, step, error);
      }
    }
    await append({ step, status: "compensated" });
  };

  if (parallel) await Promise.all(pending.map(undo));
  else for (const step of pending) await undo(step);
  return pending;
}

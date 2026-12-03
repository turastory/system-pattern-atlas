/**
 * Hedged requests with the rules of gRPC's hedgingPolicy (gRFC A6):
 * - the first attempt goes out at once; while no attempt has succeeded, another copy goes out
 *   every `hedgingDelayMs`, up to `maxAttempts` copies in all (0 sends them all at once);
 * - the first success wins and every other copy is cancelled through its AbortSignal;
 * - a non-fatal error sends the next copy at once instead of waiting; any other error cancels
 *   the rest and is returned;
 * - when every copy has failed, the last error is returned; there are no further retries.
 *
 * `HedgeBudget` caps the extra copies at a share of requests, the way Finagle's
 * BackupRequestFilter caps backups with `maxExtraLoad` (simplified: a capped balance instead of
 * Finagle's 10 s window).
 *
 * Only hedge calls that are safe to run more than once: losing copies may already have run.
 */

export interface HedgingPolicy {
  /** hedgingPolicy `maxAttempts`: copies sent at most, the first included (gRPC default cap: 5). */
  readonly maxAttempts: number;
  /** hedgingPolicy `hedgingDelay` in ms: the wait before each further copy. */
  readonly hedgingDelayMs: number;
  /** hedgingPolicy `nonFatalStatusCodes`: errors after which the next copy goes out at once. */
  readonly isNonFatal?: (error: unknown) => boolean;
}

export interface HedgeBudgetConfig {
  /** Extra copies allowed per request, e.g. 0.05 for at most 5% extra load. */
  readonly maxExtraLoad: number;
  /** The most unused allowance kept, so a quiet hour can't pay for a burst of hedges. */
  readonly maxBalance: number;
}

export class HedgeBudget {
  private credit = 0;

  constructor(private readonly config: HedgeBudgetConfig) {}

  /** A new request: adds `maxExtraLoad` worth of allowance (rounded, so 10 x 0.1 makes 1). */
  onRequest(): void {
    const credit = Math.round((this.credit + this.config.maxExtraLoad) * 1e9) / 1e9;
    this.credit = Math.min(this.config.maxBalance, credit);
  }

  /** Takes one extra copy's worth if there is one. */
  tryHedge(): boolean {
    if (this.credit < 1) return false;
    this.credit -= 1;
    return true;
  }

  get balance(): number {
    return this.credit;
  }
}

export type SendAttempt<T> = (signal: AbortSignal, attempt: number) => Promise<T>;

/** Sends `send` as hedged copies under `policy` and resolves with the first success. */
export function hedged<T>(
  send: SendAttempt<T>,
  policy: HedgingPolicy,
  budget?: HedgeBudget,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const controllers: AbortController[] = [];
    const answered = new Set<AbortController>();
    let inFlight = 0;
    let settled = false;
    let noMoreCopies = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (done: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const controller of controllers) if (!answered.has(controller)) controller.abort();
      done();
    };

    const canSendMore = () => !noMoreCopies && controllers.length < policy.maxAttempts;

    /** Sends one more copy; false when the policy or the budget says no. */
    const launch = (): boolean => {
      if (settled || !canSendMore()) return false;
      if (controllers.length > 0 && budget && !budget.tryHedge()) {
        noMoreCopies = true;
        return false;
      }
      const controller = new AbortController();
      controllers.push(controller);
      inFlight += 1;
      send(controller.signal, controllers.length).then(
        (value) => {
          answered.add(controller);
          finish(() => resolve(value));
        },
        (error: unknown) => {
          answered.add(controller);
          inFlight -= 1;
          if (settled) return;
          if (!policy.isNonFatal?.(error)) {
            finish(() => reject(error));
            return;
          }
          clearTimeout(timer);
          if (launch()) schedule();
          else if (inFlight === 0) finish(() => reject(error));
        },
      );
      return true;
    };

    const schedule = () => {
      if (!canSendMore()) return;
      if (policy.hedgingDelayMs <= 0) {
        while (launch());
        return;
      }
      timer = setTimeout(() => {
        if (launch()) schedule();
      }, policy.hedgingDelayMs);
    };

    budget?.onRequest();
    launch();
    schedule();
  });
}

/**
 * Fan-out arithmetic and a fan-out call that can stop waiting early.
 *
 * A request that calls n backends in parallel and waits for all of them is as slow as the
 * slowest one. If each call is slow with probability p, independently, the request meets at
 * least one slow call with probability 1 - (1 - p)^n, which reproduces the 63% example in
 * The Tail at Scale (CACM 2013).
 */

/** Share of fan-out requests that meet at least one slow call. */
export function slowShare(p: number, n: number): number {
  return 1 - (1 - p) ** n;
}

/** Smallest fan-out at which at least `share` of requests meet a slow call. */
export function fanOutReaching(p: number, share: number): number {
  return Math.ceil(Math.log(1 - share) / Math.log(1 - p));
}

/** When a request that waits for `need` of its calls finishes: the need-th fastest latency. */
export function finishTime(latencies: readonly number[], need = latencies.length): number {
  const sorted = [...latencies].sort((a, b) => a - b);
  const answer = sorted[Math.min(Math.max(need, 1), sorted.length) - 1];
  if (answer === undefined) throw new Error("no calls");
  return answer;
}

export type Call<T> = (signal: AbortSignal) => Promise<T>;

export interface FanOutOptions {
  /** Answers to wait for; the default waits for every call. */
  readonly need?: number;
  /** Give up waiting after this many ms and return what has arrived. */
  readonly deadlineMs?: number;
}

export interface FanOutResult<T> {
  /** One slot per call, in call order; undefined when it did not answer in time or failed. */
  readonly results: readonly (T | undefined)[];
  readonly answered: number;
  readonly failed: number;
  /** True when the deadline ended the wait before `need` answers. */
  readonly timedOut: boolean;
}

/**
 * Calls every backend at once and resolves when `need` have answered, when the deadline passes,
 * or when too many have failed to reach `need`. Calls still running are aborted. Answering with
 * fewer than all is the "good enough" response: the caller must be able to use partial results.
 */
export function fanOut<T>(
  calls: readonly Call<T>[],
  { need = calls.length, deadlineMs }: FanOutOptions = {},
): Promise<FanOutResult<T>> {
  const controller = new AbortController();
  const results: (T | undefined)[] = calls.map(() => undefined);
  let answered = 0;
  let failed = 0;
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isDone = false;
    const finish = (timedOut: boolean) => {
      if (isDone) return;
      isDone = true;
      if (timer !== undefined) clearTimeout(timer);
      controller.abort();
      resolve({ results: [...results], answered, failed, timedOut });
    };
    if (deadlineMs !== undefined) timer = setTimeout(() => finish(true), deadlineMs);
    if (calls.length === 0 || need <= 0) finish(false);
    calls.forEach((call, index) => {
      call(controller.signal).then(
        (value) => {
          if (isDone) return;
          results[index] = value;
          answered += 1;
          if (answered >= need) finish(false);
        },
        () => {
          if (isDone) return;
          failed += 1;
          if (calls.length - failed < need) finish(false);
        },
      );
    });
  });
}

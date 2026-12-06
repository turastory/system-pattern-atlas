// Dark launch inside a Node.js service, the same rules as shadow.go: send a copy of live read
// requests to the new path (the candidate) in the background, compare its answer with the
// current path's (the primary) and always return the primary's. The copy starts after the
// primary has answered, runs under its own timeout and is dropped when too many copies are
// already in flight. Requests that change state are never copied.

export interface Answer {
  readonly status: number;
  readonly body: Readonly<Record<string, unknown>>;
}

export interface ShadowRequest {
  readonly method: string;
  readonly path: string;
}

export type Call = (request: ShadowRequest, signal: AbortSignal) => Promise<Answer>;

export interface ShadowResult {
  readonly path: string;
  readonly isMatch: boolean;
  readonly candidate?: Answer;
  /** The candidate's error or timeout. */
  readonly error?: unknown;
  readonly elapsedMs: number;
}

export interface ShadowOptions {
  readonly candidate: Call;
  /**
   * Body fields that differ on every call (timestamps, request IDs). Without them every answer
   * is a mismatch and the real ones are lost in the noise.
   */
  readonly ignore?: readonly string[];
  /** Bounds one candidate call. It never delays the user's answer. */
  readonly timeoutMs: number;
  /** Caps concurrent candidate calls; extra copies are dropped, not queued. 0 means no cap. */
  readonly maxInFlight?: number;
  readonly report?: (result: ShadowResult) => void;
}

/** Only reads may be sent twice. */
export function isCopyable(request: ShadowRequest): boolean {
  return request.method === "GET" || request.method === "HEAD";
}

/** Status and every body field except the ignored ones. */
export function same(a: Answer, b: Answer, ignore: readonly string[] = []): boolean {
  if (a.status !== b.status) return false;
  const keys = new Set([...Object.keys(a.body), ...Object.keys(b.body)]);
  for (const key of keys) {
    if (ignore.includes(key)) continue;
    if (JSON.stringify(a.body[key]) !== JSON.stringify(b.body[key])) return false;
  }
  return true;
}

export class Shadow {
  private inFlight = 0;
  dropped = 0;

  constructor(private readonly options: ShadowOptions) {}

  /** Answers with the primary and, for a copyable request, starts the candidate after it. */
  async serve(request: ShadowRequest, primary: Call, signal: AbortSignal): Promise<Answer> {
    const answer = await primary(request, signal);
    if (!isCopyable(request)) return answer;
    const { maxInFlight = 0 } = this.options;
    if (maxInFlight > 0 && this.inFlight >= maxInFlight) {
      this.dropped++;
      return answer;
    }
    this.inFlight++;
    // Not awaited: the copy outlives the user's request and has its own timeout.
    void this.copy(request, answer);
    return answer;
  }

  private async copy(request: ShadowRequest, primaryAnswer: Answer) {
    const { candidate, ignore, timeoutMs, report } = this.options;
    const started = performance.now();
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      // The race enforces the timeout even when the candidate ignores the signal.
      const answer = await Promise.race([
        candidate(request, signal),
        new Promise<never>((_, reject) =>
          signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }),
        ),
      ]);
      report?.({
        path: request.path,
        isMatch: same(primaryAnswer, answer, ignore),
        candidate: answer,
        elapsedMs: performance.now() - started,
      });
    } catch (error) {
      report?.({
        path: request.path,
        isMatch: false,
        error,
        elapsedMs: performance.now() - started,
      });
    } finally {
      this.inFlight--;
    }
  }
}

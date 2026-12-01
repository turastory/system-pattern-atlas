/**
 * Deadline propagation for one service in a call chain (sources in
 * research/claims/deadline-propagation.tsv):
 * - The incoming request carries the time left as a relative timeout: gRPC's `grpc-timeout`
 *   header (an integer of at most 8 digits plus a unit: H, M, S, m, u, n) or, behind Envoy,
 *   `x-envoy-expected-rq-timeout-ms`. The service turns it into a local deadline by adding its
 *   own clock's now. Sending time left instead of a timestamp keeps clock skew out of it.
 * - A request whose deadline has passed is dropped before any work starts (DEADLINE_EXCEEDED).
 * - Work in progress stops once the deadline passes.
 * - An outgoing call carries what is left, optionally minus a reserve for the network and
 *   for handling the reply. When nothing is left, the call is not made.
 * All times are milliseconds on the local clock.
 */

const GRPC_UNITS_MS = {
  H: 3_600_000,
  M: 60_000,
  S: 1_000,
  m: 1,
  u: 0.001,
  n: 0.000_001,
} as const;

/** Largest TimeoutValue the gRPC HTTP/2 protocol allows (8 digits). */
const MAX_TIMEOUT_VALUE = 99_999_999;

/** Encodes a timeout for the `grpc-timeout` header, rounding up to whole milliseconds. */
export function encodeGrpcTimeout(ms: number): string {
  // grpc-go sends "0n" for a deadline that has already passed.
  if (ms <= 0) return "0n";
  const millis = Math.ceil(ms);
  if (millis <= MAX_TIMEOUT_VALUE) return `${millis}m`;
  const seconds = Math.ceil(millis / 1000);
  if (seconds <= MAX_TIMEOUT_VALUE) return `${seconds}S`;
  return `${Math.ceil(seconds / 60)}M`;
}

/** Parses a `grpc-timeout` header value into milliseconds. Throws on a malformed value. */
export function parseGrpcTimeout(value: string): number {
  const match = /^(\d{1,8})([HMSmun])$/.exec(value);
  if (!match) throw new Error(`malformed grpc-timeout: ${value}`);
  const unit = match[2] as keyof typeof GRPC_UNITS_MS;
  return Number(match[1]) * GRPC_UNITS_MS[unit];
}

export class Deadline {
  private constructor(
    /** The deadline on this process's clock. */
    readonly at: number,
  ) {}

  /** The first service sets the budget for the whole chain. */
  static fromTimeout(nowMs: number, timeoutMs: number): Deadline {
    return new Deadline(nowMs + timeoutMs);
  }

  /** From a relative timeout received in a header: what the caller had left when it sent. */
  static fromGrpcTimeout(nowMs: number, header: string): Deadline {
    return new Deadline(nowMs + parseGrpcTimeout(header));
  }

  /**
   * From an absolute timestamp read off the sender's clock, compared against this machine's
   * clock. If this clock runs ahead of the sender's, the deadline passes early here; if it runs
   * behind, late. Shown for contrast: prefer fromGrpcTimeout.
   */
  static fromAbsolute(senderDeadlineMs: number): Deadline {
    return new Deadline(senderDeadlineMs);
  }

  remainingMs(nowMs: number): number {
    return this.at - nowMs;
  }

  expired(nowMs: number): boolean {
    return nowMs >= this.at;
  }

  /**
   * The timeout to send with an outgoing call, or null when the call should not be made.
   * `reserveMs` keeps a little back for the network and for handling the reply.
   */
  outgoingTimeoutMs(nowMs: number, reserveMs = 0): number | null {
    const left = this.remainingMs(nowMs) - reserveMs;
    return left > 0 ? left : null;
  }

  /** Headers for an outgoing call, or null when the budget is spent. */
  outgoingHeaders(nowMs: number, reserveMs = 0): Record<string, string> | null {
    const left = this.outgoingTimeoutMs(nowMs, reserveMs);
    if (left === null) return null;
    return {
      "grpc-timeout": encodeGrpcTimeout(left),
      // Read by the local egress Envoy as the route timeout for this request.
      "x-envoy-upstream-rq-timeout-ms": String(Math.ceil(left)),
    };
  }
}

/** Runs `work` with the deadline's time left, aborting it when the deadline passes. */
export async function withDeadline<T>(
  deadline: Deadline,
  work: (signal: AbortSignal) => Promise<T>,
  now: () => number = Date.now,
): Promise<T> {
  const left = deadline.remainingMs(now());
  if (left <= 0) throw new DeadlineExceededError();
  const signal = AbortSignal.timeout(left);
  return Promise.race([
    work(signal),
    new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(new DeadlineExceededError()), { once: true });
    }),
  ]);
}

export class DeadlineExceededError extends Error {
  constructor() {
    super("DEADLINE_EXCEEDED");
    this.name = "DeadlineExceededError";
  }
}

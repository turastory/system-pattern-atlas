/**
 * What a client and a cluster member can tell during a network partition, as the etcd runs on
 * this page show it:
 * - A member commits a write only while it reaches a majority of the voting members
 *   (`quorum(n)` = floor(n / 2) + 1). The side without a majority must refuse or serve old data.
 * - A client whose request times out doesn't know what happened. A member cut off from its peers
 *   and a paused member both look like a timeout; the write may or may not be applied later.
 *   A refused connection is different: the request never reached a server.
 * - So a timed-out write may be retried through another member only when repeating it is
 *   harmless (setting a key to a value, or a request with an idempotency key).
 */

/** Members that must answer for a write to commit: a strict majority. */
export function quorum(members: number): number {
  if (!Number.isInteger(members) || members < 1) throw new RangeError("members must be >= 1");
  return Math.floor(members / 2) + 1;
}

/** Whether a member that reaches `reachable` voting members, itself included, can commit. */
export function canCommit(reachable: number, members: number): boolean {
  return reachable >= quorum(members);
}

export type Outcome<T> =
  | { readonly kind: "ok"; readonly value: T }
  /** Timed out: the write may or may not have been applied. */
  | { readonly kind: "unknown"; readonly reason: string }
  /** The connection was refused: the request never reached a server. */
  | { readonly kind: "notSent"; readonly reason: string };

const NOT_SENT = new Set(["ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH"]);

/** Error codes that mean the server gave up waiting, the same as a client timeout. */
export const SERVER_TIMEOUTS = [
  "etcdserver: request timed out",
  "etcdserver: request timed out, possibly due to previous leader failure",
] as const;

function codeOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const cause = (error as { cause?: { code?: unknown } }).cause;
  if (typeof cause?.code === "string") return cause.code;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Runs `send` with a deadline and sorts the result into ok, unknown (timed out on the client or
 * on the server) and notSent (connection refused). Any other error is rethrown.
 */
export async function callWithTimeout<T>(
  send: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<Outcome<T>> {
  try {
    return { kind: "ok", value: await send(AbortSignal.timeout(timeoutMs)) };
  } catch (error) {
    const name = error instanceof Error ? error.name : "";
    if (name === "TimeoutError" || name === "AbortError")
      return { kind: "unknown", reason: "client timeout" };
    const message = error instanceof Error ? error.message : String(error);
    if ((SERVER_TIMEOUTS as readonly string[]).includes(message))
      return { kind: "unknown", reason: message };
    const code = codeOf(error);
    if (code && NOT_SENT.has(code)) return { kind: "notSent", reason: code };
    throw error;
  }
}

export interface Attempt {
  readonly member: string;
  readonly outcome: Outcome<unknown>["kind"];
}

/**
 * Sends an idempotent write to each member in turn until one succeeds. A timeout on one member
 * says nothing about the others, so the next member is tried with a fresh deadline.
 */
export async function idempotentWrite<T>(
  members: readonly string[],
  send: (member: string, signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
): Promise<{ readonly result: Outcome<T>; readonly attempts: readonly Attempt[] }> {
  const attempts: Attempt[] = [];
  let result: Outcome<T> = { kind: "notSent", reason: "no members" };
  for (const member of members) {
    result = await callWithTimeout((signal) => send(member, signal), timeoutMs);
    attempts.push({ member, outcome: result.kind });
    if (result.kind === "ok") break;
  }
  return { result, attempts };
}

/**
 * Idempotency key on the server: the first request with a key runs and its response is stored;
 * a retry with the same key gets the stored response instead of running again.
 *
 * - The key is scoped to the caller (an account), so two accounts can't collide or read each
 *   other's responses.
 * - A retry that arrives while the first request still runs gets 409, and a reused key with a
 *   different payload gets 422 (the status codes draft-ietf-httpapi-idempotency-key-header
 *   recommends).
 * - A key is kept for `retentionMs`; a request after that runs as a new one.
 *
 * Table and statements (PostgreSQL): idempotency_keys.sql. The store sits behind an interface so
 * any driver fits; the tests use an in-memory fake.
 */

export interface StoredResponse {
  readonly status: number;
  readonly body: string;
}

export interface IdempotencyRecord {
  readonly fingerprint: string;
  /** When the key was first used (ms since epoch). */
  readonly createdAt: number;
  /** Set while a request with this key runs; null once its response is stored. */
  readonly lockedAt: number | null;
  readonly response: StoredResponse | null;
}

export interface IdempotencyOptions {
  /** How long a key is kept. A retry after this runs as a new request (Stripe API v1: at least 24 h). */
  readonly retentionMs: number;
  /** A lock older than this belongs to a request that died; another request may take the key over. */
  readonly lockTimeoutMs: number;
}

export type Decision =
  /** First use, or the key expired: claim it and run. */
  | { readonly kind: "execute" }
  /** Same key and payload, finished: send the stored response again. */
  | { readonly kind: "replay"; readonly response: StoredResponse }
  /** Same key and payload, still running: 409 Conflict. */
  | { readonly kind: "in-progress" }
  /** Same key, different payload: 422 Unprocessable Content. */
  | { readonly kind: "mismatch" };

/** What to do with a request whose key may have been seen. Pure, so the simulation runs it too. */
export function decide(
  existing: IdempotencyRecord | undefined,
  fingerprint: string,
  now: number,
  { retentionMs, lockTimeoutMs }: IdempotencyOptions,
): Decision {
  if (!existing || now - existing.createdAt >= retentionMs) return { kind: "execute" };
  if (existing.fingerprint !== fingerprint) return { kind: "mismatch" };
  if (existing.response) return { kind: "replay", response: existing.response };
  if (existing.lockedAt !== null && now - existing.lockedAt >= lockTimeoutMs) {
    // The request holding the lock died before storing a response. Running again is safe only
    // if the operation can tell what the dead attempt already did (see takeOver).
    return { kind: "execute" };
  }
  return { kind: "in-progress" };
}

export interface IdempotencyStore {
  /** INSERT ... ON CONFLICT DO NOTHING: true when this call created the row and holds its lock. */
  insert(scope: string, key: string, fingerprint: string): Promise<boolean>;
  get(scope: string, key: string): Promise<IdempotencyRecord | undefined>;
  /**
   * Claims an expired key, or a key whose lock timed out, in one conditional UPDATE. False when
   * another request claimed it first. The database checks the times again, so two servers
   * can't both take the key over.
   */
  takeOver(
    scope: string,
    key: string,
    fingerprint: string,
    options: IdempotencyOptions,
  ): Promise<boolean>;
  /** Stores the response and clears the lock. */
  complete(scope: string, key: string, response: StoredResponse): Promise<void>;
  /** Deletes the row, so a retry runs again. Only for failures that applied nothing. */
  release(scope: string, key: string): Promise<void>;
}

export interface IdempotentRequest {
  /** Who the key belongs to, e.g. the authenticated account id. */
  readonly scope: string;
  readonly key: string;
  /** From fingerprintOf(): detects a key reused with a different payload. */
  readonly fingerprint: string;
}

export interface IdempotentResponse extends StoredResponse {
  /** True when the response is a stored one (Stripe sends `Idempotent-Replayed: true`). */
  readonly replayed: boolean;
}

const CONFLICT: IdempotentResponse = {
  status: 409,
  body: '{"error":"a request with this Idempotency-Key is still being processed"}',
  replayed: false,
};
const MISMATCH: IdempotentResponse = {
  status: 422,
  body: '{"error":"this Idempotency-Key was used with a different request payload"}',
  replayed: false,
};

/**
 * Runs `execute` at most once per key while the key is kept. Store the response the client
 * should see on every retry, errors included; throw only for failures that applied nothing,
 * so the key is released and a retry runs again.
 */
export async function handleIdempotent(
  store: IdempotencyStore,
  request: IdempotentRequest,
  execute: () => Promise<StoredResponse>,
  options: IdempotencyOptions,
  now: () => number = Date.now,
): Promise<IdempotentResponse> {
  const { scope, key, fingerprint } = request;
  let claimed = await store.insert(scope, key, fingerprint);
  if (!claimed) {
    const decision = decide(await store.get(scope, key), fingerprint, now(), options);
    if (decision.kind === "replay") return { ...decision.response, replayed: true };
    if (decision.kind === "mismatch") return MISMATCH;
    if (decision.kind === "in-progress") return CONFLICT;
    claimed = await store.takeOver(scope, key, fingerprint, options);
    if (!claimed) return CONFLICT;
  }

  let response: StoredResponse;
  try {
    response = await execute();
  } catch (error) {
    await store.release(scope, key);
    throw error;
  }
  await store.complete(scope, key, response);
  return { ...response, replayed: false };
}

/** SHA-256 of method, path and body: the same payload gives the same fingerprint. */
export async function fingerprintOf(method: string, path: string, body: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${method}\n${path}\n${body}`);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Reads the Idempotency-Key header. The draft defines it as a Structured Field String
 * ("..."), while Stripe and Adyen take the bare value, so both are accepted. Returns undefined
 * for a missing or malformed key: answer 400 before doing any work.
 */
export function parseIdempotencyKey(header: string | null | undefined): string | undefined {
  if (!header) return undefined;
  const quoted = /^"(.*)"$/.exec(header.trim());
  const key = quoted ? quoted[1] : header.trim();
  if (!key || key.length > 255 || !/^[\x21-\x7e]+$/.test(key)) return undefined;
  return key;
}

/* ---------- Client: one key per operation, the same key on every attempt ---------- */

export interface PostOptions {
  readonly maxAttempts: number;
  readonly retryDelayMs: number;
  readonly sleep?: (ms: number) => Promise<void>;
  /** Make it once per operation and keep it, e.g. with the order it pays for. */
  readonly idempotencyKey: string;
}

/**
 * POSTs with an Idempotency-Key and retries network errors, 409 (the first attempt is still
 * running) and 5xx with the same key and body. A new key would make the server run it again.
 */
export async function postWithKey(
  fetchFn: typeof fetch,
  url: string,
  body: string,
  { maxAttempts, retryDelayMs, idempotencyKey, sleep = defaultSleep }: PostOptions,
): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body,
      });
      const retryable = response.status === 409 || response.status >= 500;
      if (!retryable || attempt >= maxAttempts) return response;
    } catch (error) {
      // No response: the server may or may not have run it. Only the same key makes a retry safe.
      if (attempt >= maxAttempts) throw error;
    }
    await sleep(retryDelayMs);
  }
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

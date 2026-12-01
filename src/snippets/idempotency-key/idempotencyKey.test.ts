import { describe, expect, it, vi } from "vitest";

import { MemoryIdempotencyStore } from "@/snippets/idempotency-key/fakes";
import {
  decide,
  fingerprintOf,
  handleIdempotent,
  parseIdempotencyKey,
  postWithKey,
  type IdempotencyRecord,
  type StoredResponse,
} from "@/snippets/idempotency-key/idempotencyKey";

const OPTIONS = { retentionMs: 24 * 3600_000, lockTimeoutMs: 60_000 };
const CREATED: StoredResponse = { status: 201, body: '{"id":"pay_1"}' };

function setup() {
  let now = 1_000_000;
  const store = new MemoryIdempotencyStore(() => now);
  let charges = 0;
  const charge = async (): Promise<StoredResponse> => {
    charges += 1;
    return CREATED;
  };
  return {
    store,
    advance: (ms: number) => {
      now += ms;
    },
    clock: () => now,
    charge,
    charges: () => charges,
  };
}

const request = (fingerprint = "fp-a", scope = "acct_1") => ({ scope, key: "k-1", fingerprint });

describe("decide", () => {
  const record = (overrides: Partial<IdempotencyRecord>): IdempotencyRecord => ({
    fingerprint: "fp-a",
    createdAt: 0,
    lockedAt: null,
    response: CREATED,
    ...overrides,
  });

  it("runs a new key, replays a finished one and rejects a running one", () => {
    expect(decide(undefined, "fp-a", 10, OPTIONS)).toEqual({ kind: "execute" });
    expect(decide(record({}), "fp-a", 10, OPTIONS)).toEqual({ kind: "replay", response: CREATED });
    expect(decide(record({ lockedAt: 5, response: null }), "fp-a", 10, OPTIONS)).toEqual({
      kind: "in-progress",
    });
  });

  it("rejects the same key with another payload, even while it runs", () => {
    expect(decide(record({}), "fp-b", 10, OPTIONS).kind).toBe("mismatch");
    expect(decide(record({ lockedAt: 5, response: null }), "fp-b", 10, OPTIONS).kind).toBe(
      "mismatch",
    );
  });

  it("forgets a key after the retention and takes over a lock after the lock timeout", () => {
    expect(decide(record({}), "fp-b", OPTIONS.retentionMs, OPTIONS).kind).toBe("execute");
    const running = record({ lockedAt: 0, response: null });
    expect(decide(running, "fp-a", OPTIONS.lockTimeoutMs - 1, OPTIONS).kind).toBe("in-progress");
    expect(decide(running, "fp-a", OPTIONS.lockTimeoutMs, OPTIONS).kind).toBe("execute");
  });
});

describe("handleIdempotent", () => {
  it("charges once and replays the stored response to a retry", async () => {
    const t = setup();
    const first = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    t.advance(1000);
    const retry = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    expect(first).toEqual({ ...CREATED, replayed: false });
    expect(retry).toEqual({ ...CREATED, replayed: true });
    expect(t.charges()).toBe(1);
  });

  it("answers 409 to a retry while the first request still runs", async () => {
    const t = setup();
    let finish = (): void => undefined;
    const slow = () =>
      new Promise<StoredResponse>((resolve) => {
        finish = () => resolve(CREATED);
      }).then(async (response) => {
        await t.charge();
        return response;
      });
    const first = handleIdempotent(t.store, request(), slow, OPTIONS, t.clock);
    await vi.waitFor(() => expect(t.store.rows.size).toBe(1));
    const concurrent = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    expect(concurrent.status).toBe(409);
    finish();
    await first;
    const later = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    expect(later).toEqual({ ...CREATED, replayed: true });
    expect(t.charges()).toBe(1);
  });

  it("answers 422 to the same key with a different payload", async () => {
    const t = setup();
    await handleIdempotent(t.store, request("fp-a"), t.charge, OPTIONS, t.clock);
    const changed = await handleIdempotent(t.store, request("fp-b"), t.charge, OPTIONS, t.clock);
    expect(changed.status).toBe(422);
    expect(t.charges()).toBe(1);
  });

  it("scopes keys to the account", async () => {
    const t = setup();
    await handleIdempotent(t.store, request("fp-a", "acct_1"), t.charge, OPTIONS, t.clock);
    const other = await handleIdempotent(
      t.store,
      request("fp-b", "acct_2"),
      t.charge,
      OPTIONS,
      t.clock,
    );
    expect(other.replayed).toBe(false);
    expect(t.charges()).toBe(2);
  });

  it("runs again once the key has expired", async () => {
    const t = setup();
    await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    t.advance(OPTIONS.retentionMs);
    const late = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    expect(late.replayed).toBe(false);
    expect(t.charges()).toBe(2);
  });

  it("stores error responses too, but releases the key when execute throws", async () => {
    const t = setup();
    const declined = async (): Promise<StoredResponse> => ({ status: 402, body: "declined" });
    await handleIdempotent(t.store, request(), declined, OPTIONS, t.clock);
    const retry = await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock);
    expect(retry).toEqual({ status: 402, body: "declined", replayed: true });

    const other = { ...request(), key: "k-2" };
    const failing = () => Promise.reject(new Error("database unavailable"));
    await expect(handleIdempotent(t.store, other, failing, OPTIONS, t.clock)).rejects.toThrow();
    expect(await t.store.get(other.scope, other.key)).toBeUndefined();
  });

  it("takes over a key whose request died after the lock timeout", async () => {
    const t = setup();
    await t.store.insert("acct_1", "k-1", "fp-a"); // the first server died here
    t.advance(OPTIONS.lockTimeoutMs - 1);
    expect((await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock)).status).toBe(
      409,
    );
    t.advance(1);
    expect((await handleIdempotent(t.store, request(), t.charge, OPTIONS, t.clock)).status).toBe(
      201,
    );
  });
});

describe("helpers", () => {
  it("fingerprints the payload", async () => {
    const a = await fingerprintOf("POST", "/v1/payments", '{"amount":4200}');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await fingerprintOf("POST", "/v1/payments", '{"amount":4200}')).toBe(a);
    expect(await fingerprintOf("POST", "/v1/payments", '{"amount":4300}')).not.toBe(a);
  });

  it("reads a quoted or bare key and rejects malformed ones", () => {
    expect(parseIdempotencyKey('"8e03978e-40d5-43e8-bc93-6894a57f9324"')).toBe(
      "8e03978e-40d5-43e8-bc93-6894a57f9324",
    );
    expect(parseIdempotencyKey("KG5LxwFBepaKHyUD")).toBe("KG5LxwFBepaKHyUD");
    expect(parseIdempotencyKey(undefined)).toBeUndefined();
    expect(parseIdempotencyKey('""')).toBeUndefined();
    expect(parseIdempotencyKey("a b")).toBeUndefined();
    expect(parseIdempotencyKey("x".repeat(256))).toBeUndefined();
  });

  it("retries with the same key after a lost response and a 409", async () => {
    const keys: string[] = [];
    const replies = [
      () => Promise.reject(new TypeError("fetch failed")),
      () => Promise.resolve(new Response("busy", { status: 409 })),
      () => Promise.resolve(new Response('{"id":"pay_1"}', { status: 201 })),
    ];
    const fetchFn = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      keys.push(new Headers(init?.headers).get("Idempotency-Key") ?? "");
      return (replies[keys.length - 1] ?? replies[2])!();
    });
    const response = await postWithKey(
      fetchFn as typeof fetch,
      "https://api.test/v1/payments",
      "{}",
      {
        maxAttempts: 4,
        retryDelayMs: 0,
        idempotencyKey: "order-42-payment",
        sleep: async () => undefined,
      },
    );
    expect(response.status).toBe(201);
    expect(keys).toEqual(["order-42-payment", "order-42-payment", "order-42-payment"]);
  });

  it("does not retry a 422 or other client errors", async () => {
    const fetchFn = vi.fn(async () => new Response("mismatch", { status: 422 }));
    const response = await postWithKey(fetchFn as unknown as typeof fetch, "u", "{}", {
      maxAttempts: 4,
      retryDelayMs: 0,
      idempotencyKey: "k",
      sleep: async () => undefined,
    });
    expect(response.status).toBe(422);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

import { describe, expect, it } from "vitest";

import {
  Bulkhead,
  BulkheadFullError,
  SemaphoreCore,
  ThreadPoolCore,
} from "@/snippets/bulkhead/bulkhead";

describe("SemaphoreCore", () => {
  it("rejects at once when full and maxWaitDuration is 0 (Resilience4j's default)", () => {
    const pool = new SemaphoreCore<number>({ maxConcurrentCalls: 2, maxWaitDurationMs: 0 });
    expect(pool.tryEnter(1, 0)).toBe("permitted");
    expect(pool.tryEnter(2, 0)).toBe("permitted");
    expect(pool.tryEnter(3, 0)).toBe("rejected");
    expect(pool.availableConcurrentCalls).toBe(0);
  });

  it("hands a freed permit to the first waiter, and a newcomer can't overtake it", () => {
    const pool = new SemaphoreCore<number>({ maxConcurrentCalls: 1, maxWaitDurationMs: 100 });
    pool.tryEnter(1, 0);
    expect(pool.tryEnter(2, 10)).toBe("waiting");
    expect(pool.tryEnter(3, 20)).toBe("waiting");
    expect(pool.release()).toBe(2);
    expect(pool.activeCalls).toBe(1);
    expect(pool.waitingCalls).toEqual([3]);
  });

  it("rejects waiters whose maxWaitDuration ran out", () => {
    const pool = new SemaphoreCore<number>({ maxConcurrentCalls: 1, maxWaitDurationMs: 100 });
    pool.tryEnter(1, 0);
    pool.tryEnter(2, 0);
    pool.tryEnter(3, 50);
    expect(pool.expire(99)).toEqual([]);
    expect(pool.expire(100)).toEqual([2]);
    expect(pool.waitingCalls).toEqual([3]);
    expect(pool.release()).toBe(3);
  });

  it("frees the permit when nobody waits", () => {
    const pool = new SemaphoreCore<number>({ maxConcurrentCalls: 1, maxWaitDurationMs: 0 });
    pool.tryEnter(1, 0);
    expect(pool.release()).toBeNull();
    expect(pool.availableConcurrentCalls).toBe(1);
  });
});

describe("ThreadPoolCore (ThreadPoolExecutor order: core threads, queue, max threads, reject)", () => {
  it("queues before it grows past the core size", () => {
    const pool = new ThreadPoolCore<number>({
      coreThreadPoolSize: 1,
      maxThreadPoolSize: 2,
      queueCapacity: 2,
    });
    expect([1, 2, 3, 4, 5].map((id) => pool.submit(id))).toEqual([
      "running",
      "queued",
      "queued",
      "running",
      "rejected",
    ]);
    expect(pool.runningCalls).toBe(2);
    expect(pool.complete()).toBe(2);
    expect(pool.complete()).toBe(3);
    expect(pool.complete()).toBeNull();
    expect(pool.runningCalls).toBe(1);
  });

  it("hands work straight to a thread when queueCapacity is 0", () => {
    const pool = new ThreadPoolCore<number>({
      coreThreadPoolSize: 1,
      maxThreadPoolSize: 2,
      queueCapacity: 0,
    });
    expect([1, 2, 3].map((id) => pool.submit(id))).toEqual(["running", "running", "rejected"]);
  });
});

describe("Bulkhead.execute", () => {
  function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((r) => (resolve = r));
    return { promise, resolve };
  }

  it("fails a call over maxConcurrentCalls with BulkheadFullError", async () => {
    const bulkhead = new Bulkhead("inventory", { maxConcurrentCalls: 1, maxWaitDurationMs: 0 });
    const slow = deferred();
    const first = bulkhead.execute(() => slow.promise);
    await expect(bulkhead.execute(async () => "x")).rejects.toBeInstanceOf(BulkheadFullError);
    slow.resolve();
    await first;
    await expect(bulkhead.execute(async () => "ok")).resolves.toBe("ok");
  });

  it("lets a waiting call run once a permit frees within maxWaitDuration", async () => {
    const bulkhead = new Bulkhead("inventory", { maxConcurrentCalls: 1, maxWaitDurationMs: 1000 });
    const slow = deferred();
    const first = bulkhead.execute(() => slow.promise);
    const second = bulkhead.execute(async () => "second");
    slow.resolve();
    await first;
    await expect(second).resolves.toBe("second");
    expect(bulkhead.availableConcurrentCalls).toBe(1);
  });

  it("rejects a waiting call when maxWaitDuration passes", async () => {
    const bulkhead = new Bulkhead("inventory", { maxConcurrentCalls: 1, maxWaitDurationMs: 20 });
    const slow = deferred();
    const first = bulkhead.execute(() => slow.promise);
    await expect(bulkhead.execute(async () => "x")).rejects.toBeInstanceOf(BulkheadFullError);
    slow.resolve();
    await first;
    expect(bulkhead.availableConcurrentCalls).toBe(1);
  });

  it("keeps one dependency's full bulkhead from touching another's", async () => {
    const inventory = new Bulkhead("inventory", { maxConcurrentCalls: 1, maxWaitDurationMs: 0 });
    const pricing = new Bulkhead("pricing", { maxConcurrentCalls: 1, maxWaitDurationMs: 0 });
    const stuck = deferred();
    const held = inventory.execute(() => stuck.promise);
    await expect(inventory.execute(async () => 1)).rejects.toBeInstanceOf(BulkheadFullError);
    await expect(pricing.execute(async () => 2)).resolves.toBe(2);
    stuck.resolve();
    await held;
  });
});

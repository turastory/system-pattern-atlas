import { describe, expect, it } from "vitest";

import { ConnectionPool } from "@/snippets/connection-pool-exhaustion/pool";

const config = {
  poolName: "app",
  maximumPoolSize: 2,
  connectionTimeout: 1000,
  leakDetectionThreshold: 2000,
};

describe("ConnectionPool", () => {
  it("lends idle connections at once, then makes borrowers wait", () => {
    const pool = new ConnectionPool(config);
    expect(pool.acquire(0, "a").status).toBe("granted");
    expect(pool.acquire(0, "b").status).toBe("granted");
    const third = pool.acquire(0, "c");
    expect(third.status).toBe("waiting");
    expect({ active: pool.active, waiting: pool.waiting }).toEqual({ active: 2, waiting: 1 });
  });

  it("hands a returned connection to the longest waiter", () => {
    const pool = new ConnectionPool(config);
    const a = pool.acquire(0, "a");
    pool.acquire(0, "b");
    const first = pool.acquire(10, "first");
    const second = pool.acquire(20, "second");
    pool.release(a.lease!, 300);
    expect(first.status).toBe("granted");
    expect(first.settledAt).toBe(300);
    expect(first.lease!.connection).toBe(a.lease!.connection);
    expect(second.status).toBe("waiting");
  });

  it("fails a borrower that waited connectionTimeout, counting only the others still waiting", () => {
    const pool = new ConnectionPool(config);
    pool.acquire(0, "a");
    pool.acquire(0, "b");
    const first = pool.acquire(0, "first");
    pool.acquire(500, "second");
    expect(pool.tick(999).timedOut).toEqual([]);
    expect(pool.tick(1000).timedOut).toEqual([first]);
    expect(first.error).toBe(
      "app - Connection is not available, request timed out after 1000ms " +
        "(total=2, active=2, idle=0, waiting=1)",
    );
  });

  it("reports a lease past leakDetectionThreshold once and leaves it lent", () => {
    const pool = new ConnectionPool(config);
    const a = pool.acquire(0, "a");
    expect(pool.tick(1999).leaks).toEqual([]);
    expect(pool.tick(2000).leaks).toEqual([a.lease]);
    expect(pool.tick(5000).leaks).toEqual([]);
    expect(pool.active).toBe(1);
  });

  it("never reports leaks with leakDetectionThreshold 0", () => {
    const pool = new ConnectionPool({ ...config, leakDetectionThreshold: 0 });
    pool.acquire(0, "a");
    expect(pool.tick(60_000).leaks).toEqual([]);
  });

  it("ignores a lease given back twice", () => {
    const pool = new ConnectionPool({ ...config, maximumPoolSize: 1 });
    const a = pool.acquire(0, "a");
    pool.release(a.lease!, 10);
    const b = pool.acquire(20, "b");
    pool.release(a.lease!, 30);
    expect(pool.active).toBe(1);
    expect(b.lease!.connection).toBe(a.lease!.connection);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Pool, PoolTimeoutError } from "@/snippets/connection-pooling/pool";

function setup(options: {
  max: number;
  acquireTimeoutMillis?: number;
  idleTimeoutMillis?: number;
}) {
  let next = 1;
  const destroyed: number[] = [];
  const pool = new Pool<number>(
    {
      create: async () => next++,
      destroy: async (connection) => {
        destroyed.push(connection);
      },
    },
    options,
  );
  return { pool, destroyed };
}

describe("Pool", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reuses one connection for requests one after another", async () => {
    const { pool } = setup({ max: 10 });
    for (let i = 0; i < 5; i++) await pool.use(async (connection) => expect(connection).toBe(1));
    expect(pool.stats).toMatchObject({ total: 1, idle: 1, created: 1 });
  });

  it("opens up to max, then hands a released connection to the longest waiter", async () => {
    const { pool } = setup({ max: 2 });
    const a = await pool.acquire();
    const b = await pool.acquire();
    const order: string[] = [];
    const first = pool.acquire().then((c) => order.push(`first:${c}`));
    const second = pool.acquire().then((c) => order.push(`second:${c}`));
    expect(pool.stats).toMatchObject({ total: 2, inUse: 2, waiting: 2 });
    pool.release(b);
    pool.release(a);
    await Promise.all([first, second]);
    expect(order).toEqual(["first:2", "second:1"]);
    expect(pool.stats.created).toBe(2);
  });

  it("fails a waiter after acquireTimeoutMillis", async () => {
    const { pool } = setup({ max: 1, acquireTimeoutMillis: 200 });
    await pool.acquire();
    const waiting = pool.acquire();
    const check = expect(waiting).rejects.toBeInstanceOf(PoolTimeoutError);
    await vi.advanceTimersByTimeAsync(199);
    expect(pool.stats.waiting).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await check;
    expect(pool.stats.waiting).toBe(0);
  });

  it("releases on error, closes idle connections and replaces broken ones", async () => {
    const { pool, destroyed } = setup({ max: 1, idleTimeoutMillis: 10_000 });
    await expect(
      pool.use(async () => {
        throw new Error("query failed");
      }),
    ).rejects.toThrow("query failed");
    expect(pool.stats).toMatchObject({ idle: 1, inUse: 0 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(destroyed).toEqual([1]);
    expect(pool.stats.total).toBe(0);

    const broken = await pool.acquire();
    const waiter = pool.acquire();
    pool.release(broken, true);
    expect(await waiter).toBe(3);
    expect(destroyed).toEqual([1, 2]);
  });
});

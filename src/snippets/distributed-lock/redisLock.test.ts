import { describe, expect, it } from "vitest";

import {
  acquire,
  lockValue,
  quorum,
  redlockAcquire,
  redlockRelease,
  release,
  RELEASE_SCRIPT,
  type RedisCommands,
} from "@/snippets/distributed-lock/redisLock";

/** One Redis in memory on a clock the test moves; a paused one never answers. */
class FakeRedis implements RedisCommands {
  readonly keys = new Map<string, { value: string; expiresAt: number }>();
  paused = false;
  constructor(private readonly clock: { now: number }) {}

  private live(key: string) {
    const entry = this.keys.get(key);
    if (entry && entry.expiresAt <= this.clock.now) this.keys.delete(key);
    return this.keys.get(key);
  }

  setNxPx(key: string, value: string, ttlMs: number): Promise<boolean> {
    if (this.paused) return new Promise(() => {});
    if (this.live(key)) return Promise.resolve(false);
    this.keys.set(key, { value, expiresAt: this.clock.now + ttlMs });
    return Promise.resolve(true);
  }

  evalInt(script: string, keys: readonly string[], args: readonly string[]): Promise<number> {
    if (this.paused) return new Promise(() => {});
    expect(script).toBe(RELEASE_SCRIPT);
    const [key = ""] = keys;
    if (this.live(key)?.value !== args[0]) return Promise.resolve(0);
    this.keys.delete(key);
    return Promise.resolve(1);
  }
}

describe("redisLock", () => {
  it("lets one client in and releases only its own value", async () => {
    const clock = { now: 0 };
    const redis = new FakeRedis(clock);
    const a = lockValue("A");
    const b = lockValue("B");
    expect(a).toMatch(/^A:[0-9a-f]{40}$/);
    expect(await acquire(redis, "job", a, 2000)).toBe(true);
    expect(await acquire(redis, "job", b, 2000)).toBe(false);
    clock.now = 2100; // A's key expired while A was stopped
    expect(await acquire(redis, "job", b, 2000)).toBe(true);
    expect(await release(redis, "job", a)).toBe(false);
    expect(redis.keys.get("job")?.value).toBe(b);
    expect(await release(redis, "job", b)).toBe(true);
  });

  it("takes a Redlock on a majority with one instance paused, and refuses a second holder", async () => {
    const clock = { now: 0 };
    const instances = Array.from({ length: 5 }, () => new FakeRedis(clock));
    instances[4]!.paused = true;
    const options = { timeoutMs: 50, driftMs: 10, now: () => clock.now };
    const a = await redlockAcquire(instances, "job", "A:1", 2000, options);
    expect(a).toMatchObject({ acquired: true, votes: 4, validityMs: 1990 });
    const b = await redlockAcquire(instances, "job", "B:1", 2000, options);
    expect(b).toMatchObject({ acquired: false, votes: 0, validityMs: 0 });
    clock.now = 3000; // A stopped past its validity
    const late = await redlockAcquire(instances, "job", "B:1", 2000, options);
    expect(late.acquired).toBe(true);
    expect(await redlockRelease(instances, "job", "A:1", 50)).toBe(0);
  });

  it("releases its minority when it fails", async () => {
    const clock = { now: 0 };
    const instances = Array.from({ length: 5 }, () => new FakeRedis(clock));
    for (const redis of instances.slice(0, 3))
      redis.keys.set("job", { value: "X:1", expiresAt: 1000 });
    const result = await redlockAcquire(instances, "job", "A:1", 2000, {
      timeoutMs: 50,
      driftMs: 10,
    });
    expect(result).toMatchObject({ acquired: false, votes: 2 });
    for (const redis of instances.slice(3)) expect(redis.keys.has("job")).toBe(false);
    expect(quorum(5)).toBe(3);
    expect(quorum(4)).toBe(3);
  });

  it("refuses a timeout that is not shorter than the TTL", async () => {
    await expect(
      redlockAcquire([], "job", "A:1", 100, { timeoutMs: 100, driftMs: 0 }),
    ).rejects.toThrow(RangeError);
  });
});

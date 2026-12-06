import { describe, expect, it, vi } from "vitest";

import { bucket, FlagClient, isOn, type Rule } from "@/snippets/feature-flag/flags";

const users = (n: number) => Array.from({ length: n }, (_, i) => `user-${i}`);

describe("feature flags", () => {
  it("buckets a user the same way as flags.go", () => {
    // flags_test.go pins the same value (goldenBucket).
    expect(bucket("checkout-v2", "s1", "user-42")).toBe(6270);
  });

  it("puts about the set share of users in, and raising it only adds users", () => {
    const at = (percent: number): Rule => ({ enabled: true, percent, salt: "s1" });
    const on = users(10_000).filter((id) => isOn(at(20), "checkout-v2", id)).length;
    expect(on).toBeGreaterThan(1_900);
    expect(on).toBeLessThan(2_100);
    const lost = users(10_000).filter(
      (id) => isOn(at(5), "checkout-v2", id) && !isOn(at(50), "checkout-v2", id),
    );
    expect(lost).toEqual([]);
  });

  it("targets listed users, and the kill switch turns everyone off", () => {
    const rule: Rule = { enabled: true, users: ["qa-1"], percent: 0 };
    expect(isOn(rule, "checkout-v2", "qa-1")).toBe(true);
    expect(isOn(rule, "checkout-v2", "user-1")).toBe(false);
    expect(isOn({ ...rule, enabled: false }, "checkout-v2", "qa-1")).toBe(false);
    expect(isOn({ enabled: true, percent: 100 }, "checkout-v2", "")).toBe(false);
  });

  it("keeps the last rules when the flag service is down", async () => {
    const client = new FlagClient();
    expect(client.isOn("checkout-v2", "user-1", true)).toBe(true);
    await client.refresh(async () => ({ "checkout-v2": { enabled: true, percent: 100 } }));
    await expect(
      client.refresh(async () => {
        throw new Error("connection refused");
      }),
    ).rejects.toThrow("connection refused");
    expect(client.isOn("checkout-v2", "user-1", false)).toBe(true);
    expect(client.isOn("unknown", "user-1", false)).toBe(false);
  });

  it("polls until aborted and reports failed refreshes", async () => {
    vi.useFakeTimers();
    const client = new FlagClient();
    const controller = new AbortController();
    const errors: unknown[] = [];
    let calls = 0;
    client.poll(
      async () => {
        calls++;
        if (calls === 2) throw new Error("down");
        return { "checkout-v2": { enabled: calls < 3, percent: 100 } };
      },
      1_000,
      controller.signal,
      (error) => errors.push(error),
    );
    await vi.advanceTimersByTimeAsync(2_000);
    expect(client.isOn("checkout-v2", "user-1", false)).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(client.isOn("checkout-v2", "user-1", true)).toBe(false);
    controller.abort();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(calls).toBe(3);
    expect(errors).toHaveLength(1);
    vi.useRealTimers();
  });
});

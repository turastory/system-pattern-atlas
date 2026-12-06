import { describe, expect, it } from "vitest";

import { SwrCache } from "@/snippets/stale-while-revalidate/swrCache";

function setup(options: { staleIfErrorMs?: number } = {}) {
  let now = 0;
  let version = 0;
  let isFailing = false;
  const pending: (() => void)[] = [];
  const loads: number[] = [];
  const cache = new SwrCache<string>(
    () =>
      new Promise((resolve, reject) => {
        loads.push(now);
        pending.push(() =>
          isFailing ? reject(new Error("origin down")) : resolve(`v${++version}`),
        );
      }),
    { maxAgeMs: 2000, staleWhileRevalidateMs: 4000, ...options, now: () => now },
  );
  const answerLoads = async () => {
    while (pending.length) pending.shift()!();
    await Promise.resolve();
    await Promise.resolve();
  };
  return {
    cache,
    loads,
    answerLoads,
    at: (ms: number) => (now = ms),
    fail: () => (isFailing = true),
  };
}

describe("SwrCache", () => {
  it("serves fresh, then stale with one background refresh for a burst", async () => {
    const t = setup();
    const first = t.cache.get("item");
    await t.answerLoads();
    expect(await first).toEqual({ value: "v1", status: "MISS" });
    t.at(1000);
    expect(await t.cache.get("item")).toEqual({ value: "v1", status: "HIT" });
    t.at(3000);
    const burst = await Promise.all(Array.from({ length: 20 }, () => t.cache.get("item")));
    expect(burst.every((answer) => answer.value === "v1" && answer.status === "STALE")).toBe(true);
    expect(t.loads).toEqual([0, 3000]);
    await t.answerLoads();
    expect(await t.cache.get("item")).toEqual({ value: "v2", status: "HIT" });
  });

  it("waits for the loader past the window", async () => {
    const t = setup();
    const first = t.cache.get("item");
    await t.answerLoads();
    await first;
    t.at(8000);
    const late = t.cache.get("item");
    await t.answerLoads();
    expect(await late).toEqual({ value: "v2", status: "EXPIRED" });
  });

  it("answers with the stale value when the loader fails within stale-if-error", async () => {
    const t = setup({ staleIfErrorMs: 30_000 });
    const first = t.cache.get("item");
    await t.answerLoads();
    await first;
    t.fail();
    t.at(7000);
    const answer = t.cache.get("item");
    await t.answerLoads();
    expect(await answer).toEqual({ value: "v1", status: "STALE_ON_ERROR" });
  });

  it("passes the error through without stale-if-error", async () => {
    const t = setup();
    const first = t.cache.get("item");
    await t.answerLoads();
    await first;
    t.fail();
    t.at(7000);
    const answer = t.cache.get("item");
    await t.answerLoads();
    await expect(answer).rejects.toThrow("origin down");
  });
});

import { describe, expect, it } from "vitest";

import { Coalescer } from "@/snippets/request-coalescing/coalesce";

function deferred<V>() {
  let resolve!: (value: V) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<V>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Coalescer", () => {
  it("makes one call for a burst and none cached afterwards", async () => {
    const coalescer = new Coalescer<string>();
    const call = deferred<string>();
    let calls = 0;
    const load = () => (calls++, call.promise);
    const burst = Array.from({ length: 50 }, () => coalescer.do("item", load));
    call.resolve("v1");
    const answers = await Promise.all(burst);
    expect(calls).toBe(1);
    expect(answers.filter((a) => a.joined)).toHaveLength(49);
    expect(answers.every((a) => a.value === "v1")).toBe(true);
    expect(coalescer.size).toBe(0);
    await coalescer.do("item", async () => "v2");
    expect(calls).toBe(1);
  });

  it("gives the one error to every caller in the burst", async () => {
    const coalescer = new Coalescer<string>();
    const call = deferred<string>();
    const burst = Array.from({ length: 20 }, () => coalescer.do("item", () => call.promise));
    call.reject(new Error("origin 500"));
    const results = await Promise.allSettled(burst);
    expect(results.every((r) => r.status === "rejected")).toBe(true);
  });

  it("starts a fresh call once the one in flight is older than maxAgeMs", async () => {
    let now = 0;
    const coalescer = new Coalescer<string>({ maxAgeMs: 500, now: () => now });
    const slow = deferred<string>();
    const first = coalescer.do("item", () => slow.promise);
    now = 400;
    const joined = coalescer.do("item", async () => "unused");
    now = 600;
    const fresh = await coalescer.do("item", async () => "v2");
    expect(fresh).toEqual({ value: "v2", joined: false });
    slow.resolve("v1");
    expect(await first).toEqual({ value: "v1", joined: false });
    expect(await joined).toEqual({ value: "v1", joined: true });
  });

  it("lets a caller stop waiting while the call goes on", async () => {
    const coalescer = new Coalescer<string>();
    const call = deferred<string>();
    const controller = new AbortController();
    const leaving = coalescer.do("item", () => call.promise, controller.signal);
    const staying = coalescer.do("item", () => call.promise);
    controller.abort(new Error("deadline"));
    await expect(leaving).rejects.toThrow("deadline");
    call.resolve("v1");
    expect(await staying).toEqual({ value: "v1", joined: true });
  });
});

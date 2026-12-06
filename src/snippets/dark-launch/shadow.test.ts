import { describe, expect, it } from "vitest";

import { same, Shadow, type Answer, type ShadowResult } from "@/snippets/dark-launch/shadow";

const answer = (price: number, at: number): Answer => ({
  status: 200,
  body: { item: "7", price, at },
});
const never = new AbortController().signal;
const get = { method: "GET", path: "/price?item=7" };

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => (resolve = res));
  return { promise, resolve };
}

describe("Shadow", () => {
  it("answers with the primary without waiting for the candidate", async () => {
    const release = deferred();
    const results: ShadowResult[] = [];
    const reported = deferred();
    const shadow = new Shadow({
      candidate: async () => (await release.promise, answer(10, 2)),
      ignore: ["at"],
      timeoutMs: 1_000,
      report: (result) => (results.push(result), reported.resolve()),
    });
    const got = await shadow.serve(get, async () => answer(10, 1), never);
    expect(got.body.at).toBe(1);
    expect(results).toEqual([]);
    release.resolve();
    await reported.promise;
    expect(results[0]?.isMatch).toBe(true);
  });

  it("needs ignored fields to find the real mismatches", () => {
    expect(same(answer(10, 1), answer(10, 2))).toBe(false);
    expect(same(answer(10, 1), answer(10, 2), ["at"])).toBe(true);
    expect(same(answer(10, 1), answer(11, 1), ["at"])).toBe(false);
  });

  it("reports a candidate that runs past its timeout as a mismatch", async () => {
    const reported = deferred();
    let result: ShadowResult | undefined;
    const shadow = new Shadow({
      candidate: () => new Promise<Answer>(() => {}),
      timeoutMs: 20,
      report: (r) => ((result = r), reported.resolve()),
    });
    await shadow.serve(get, async () => answer(10, 1), never);
    await reported.promise;
    expect(result?.isMatch).toBe(false);
    expect((result?.error as Error).name).toBe("TimeoutError");
  });

  it("never copies a write and drops copies beyond maxInFlight", async () => {
    let calls = 0;
    const block = deferred();
    const shadow = new Shadow({
      candidate: async () => (calls++, await block.promise, answer(10, 1)),
      timeoutMs: 1_000,
      maxInFlight: 2,
    });
    const primary = async () => answer(10, 1);
    await shadow.serve({ method: "POST", path: "/charge" }, primary, never);
    for (let i = 0; i < 5; i++) await shadow.serve(get, primary, never);
    expect(calls).toBe(2);
    expect(shadow.dropped).toBe(3);
    block.resolve();
  });
});

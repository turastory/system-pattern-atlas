import { describe, expect, it } from "vitest";

import {
  callWithTimeout,
  canCommit,
  idempotentWrite,
  quorum,
} from "@/snippets/network-partition/partition";

const never = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));

describe("network-partition rules", () => {
  it("needs a strict majority to commit", () => {
    expect([1, 2, 3, 4, 5].map(quorum)).toEqual([1, 2, 2, 3, 3]);
    expect(canCommit(1, 3)).toBe(false);
    expect(canCommit(2, 3)).toBe(true);
    expect(() => quorum(0)).toThrow(RangeError);
  });

  it("calls a timeout unknown and a refused connection not sent", async () => {
    expect(await callWithTimeout(never, 10)).toEqual({ kind: "unknown", reason: "client timeout" });
    const refused = Object.assign(new TypeError("fetch failed"), {
      cause: { code: "ECONNREFUSED" },
    });
    expect(await callWithTimeout(() => Promise.reject(refused), 1000)).toEqual({
      kind: "notSent",
      reason: "ECONNREFUSED",
    });
    expect(
      await callWithTimeout(() => Promise.reject(new Error("etcdserver: request timed out")), 1000),
    ).toEqual({ kind: "unknown", reason: "etcdserver: request timed out" });
    await expect(
      callWithTimeout(() => Promise.reject(new Error("permission denied")), 1000),
    ).rejects.toThrow("permission denied");
  });

  it("tries the next member after a timeout", async () => {
    const { result, attempts } = await idempotentWrite(
      ["np-e2", "np-e1"],
      (member, signal) => (member === "np-e2" ? never(signal) : Promise.resolve("ok")),
      10,
    );
    expect(result).toEqual({ kind: "ok", value: "ok" });
    expect(attempts).toEqual([
      { member: "np-e2", outcome: "unknown" },
      { member: "np-e1", outcome: "ok" },
    ]);
  });
});

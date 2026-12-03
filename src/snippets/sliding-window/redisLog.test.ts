import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import script from "@/snippets/sliding-window/sliding_window_log.lua?raw";
import { SlidingWindowLog } from "@/snippets/sliding-window/slidingWindow";

/*
 * research/verify/sliding-window/run.sh ran sliding_window_log.lua on Redis (image and version in
 * the file's first lines) with a fixed list of request times and recorded each decision. This
 * test replays the same times on the TypeScript SlidingWindowLog, so the script, the TypeScript
 * example and the story's scenes can't disagree.
 */
const RESULTS = resolve(process.cwd(), "evidence/verify/sliding-window/results.tsv");

interface Row {
  key: string;
  at: number;
  allowed: boolean;
  retryAfterMs: number;
}

function load(): { version: string; rows: Row[] } {
  const lines = readFileSync(RESULTS, "utf8").trim().split("\n");
  const version = lines.find((line) => line.startsWith("redis_version\t"))?.split("\t")[1] ?? "";
  const header = lines.findIndex((line) => line.startsWith("key\t"));
  const rows = lines.slice(header + 1).map((line) => {
    const [key = "", at = "", allowed = "", retryAfterMs = ""] = line.split("\t");
    return { key, at: Number(at), allowed: allowed === "1", retryAfterMs: Number(retryAfterMs) };
  });
  return { version, rows };
}

describe("sliding_window_log.lua on Redis", () => {
  const { version, rows } = load();

  it("was recorded on a real Redis", () => {
    expect(version).toMatch(/^7\.\d+\.\d+$/);
    expect(rows.length).toBeGreaterThan(30);
  });

  it("decides like SlidingWindowLog, retry-after included", () => {
    const limiters = new Map<string, SlidingWindowLog>();
    for (const row of rows) {
      let log = limiters.get(row.key);
      if (!log) {
        log = new SlidingWindowLog({ limit: 10, windowMs: 1000 });
        limiters.set(row.key, log);
      }
      const decision = log.tryAcquire(row.at);
      expect({ key: row.key, at: row.at, ...decision }).toEqual({
        key: row.key,
        at: row.at,
        allowed: row.allowed,
        retryAfterMs: row.retryAfterMs,
      });
    }
  });

  it("let at most 10 of key a's requests through in any 1 s", () => {
    const passed = rows.filter((row) => row.key === "a" && row.allowed).map((row) => row.at);
    for (const at of passed) {
      expect(passed.filter((t) => t > at - 1000 && t <= at).length).toBeLessThanOrEqual(10);
    }
  });

  it("counts each key on its own", () => {
    expect(rows.filter((row) => row.key === "b" && row.allowed).length).toBe(10);
  });

  it("removes old entries, checks, then adds, all in one script", () => {
    const order = ["ZREMRANGEBYSCORE", "ZCARD", "ZADD", "PEXPIRE"].map((cmd) =>
      script.indexOf(`'${cmd}'`),
    );
    expect(order.every((index) => index > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RELEASE_SCRIPT } from "@/snippets/distributed-lock/redisLock";
import lua from "@/snippets/distributed-lock/release.lua?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/distributed-lock/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const row = (run: string, node: string, metric: string) =>
  rows.find((cells) => cells[0] === run && cells[5] === node && cells[6] === metric)?.[7];

describe("distributed-lock release.lua", () => {
  it("is the script redisLock.ts sends, without the comments", () => {
    const body = lua
      .split("\n")
      .filter((line) => !line.startsWith("--"))
      .join("\n")
      .trim();
    expect(body).toBe(RELEASE_SCRIPT);
    expect(body).toContain('if redis.call("get", KEYS[1]) == ARGV[1] then');
  });

  it("is the file of the recorded run, where it returned 0 for an expired lock and 1 for its own", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/distributed-lock/release.lua"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(
      row("redis/lua", "file", "snippet_sha256"),
    );
    expect(row("redis/lua", "A", "release")).toBe("0");
    expect(row("redis/lua", "B", "release")).toBe("1");
    expect(row("redis/del", "A", "release")).toBe("1");
  });
});

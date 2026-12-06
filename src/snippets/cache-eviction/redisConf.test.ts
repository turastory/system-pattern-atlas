import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import conf from "@/snippets/cache-eviction/redis.conf?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/cache-eviction/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));

/** Directives in the file, without comments: name to value. */
const directives = new Map(
  conf
    .split("\n")
    .filter((line) => line.trim() !== "" && !line.startsWith("#"))
    .map((line) => {
      const [name = "", ...value] = line.trim().split(/\s+/);
      return [name, value.join(" ")] as const;
    }),
);

describe("cache-eviction redis.conf", () => {
  it("is the file redis-server started with in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/cache-eviction/redis.conf"));
    const recorded = rows.find((cells) => cells[6] === "snippet_sha256")?.[7];
    expect(createHash("sha256").update(file).digest("hex")).toBe(recorded);
  });

  it("matches what Redis 7.4.12 reported with CONFIG GET", () => {
    const reported = new Map(
      rows
        .filter((cells) => cells[0] === "ce/scan-lfu" && cells[6] === "config")
        .map((cells) => {
          const [name = "", value = ""] = cells[7]!.split(" ");
          return [name, value] as const;
        }),
    );
    expect(directives.get("maxmemory")).toBe("5mb");
    expect(reported.get("maxmemory")).toBe(String(5 * 1024 * 1024));
    for (const name of [
      "maxmemory-policy",
      "maxmemory-samples",
      "lfu-log-factor",
      "lfu-decay-time",
    ])
      expect(reported.get(name), name).toBe(directives.get(name));
  });
});

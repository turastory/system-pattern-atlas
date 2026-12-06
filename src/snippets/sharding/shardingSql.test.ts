import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/sharding/sharding.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(resolve(process.cwd(), "evidence/verify/sharding/results.tsv"), "utf8")
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "sh/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("sharding sharding.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(resolve(process.cwd(), "src/snippets/sharding/sharding.sql"));
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("split the rows over four foreign partitions and pruned to one with the key", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("INSERT 0 10000");
    const counts = [...output.matchAll(/users_(\d)\|(\d+)/g)].map((match) => Number(match[2]));
    expect(counts).toHaveLength(4);
    expect(counts.reduce((a, b) => a + b)).toBe(10_000);
    expect(cell("pg", "shard_rows").split(",").map(Number)).toEqual(counts);
    expect(output).toMatch(/Foreign Scan on users_\d users Append/);
    expect(output.match(/Async Foreign Scan on users_\d/g)).toHaveLength(4);
    expect(output).toContain("42|user42@example.com");
    expect(sql).toContain("PARTITION BY HASH (id)");
    expect(sql).toContain("async_capable 'true'");
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import sql from "@/snippets/table-partitioning/partitioning.sql?raw";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const rows = readFileSync(
  resolve(process.cwd(), "evidence/verify/table-partitioning/results.tsv"),
  "utf8",
)
  .trim()
  .split("\n")
  .map((line) => line.split("\t"));
const cell = (node: string, metric: string) =>
  rows.find(
    (cells) => cells[0] === "tp/snippet" && cells[5] === node && cells[6] === metric,
  )?.[7] ?? "";

describe("table-partitioning partitioning.sql", () => {
  it("is the file psql ran on PostgreSQL 17 in the recorded runs", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/table-partitioning/partitioning.sql"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(cell("file", "snippet_sha256"));
    expect(rows[1]?.[3]).toMatch(/^17\./);
  });

  it("printed what the comments describe", () => {
    const output = cell("pg", "snippet_output");
    expect(output).toContain("INSERT 0 172800");
    expect(output).toContain("events_2026_03|44640");
    // Plan-time pruning: only March is in the plan.
    expect(output).toMatch(/Aggregate\s+->\s+Seq Scan on events_2026_03 events\s+Filter/);
    // A generic plan prunes the other three partitions when execution starts.
    expect(output).toContain("Subplans Removed: 3");
    // Without the key, every partition's index is read.
    expect(output.match(/Bitmap Index Scan on events_2026_0\d_device_id_idx/g)).toHaveLength(4);
    expect(output).toContain(
      "unique constraint on partitioned table must include all partitioning columns",
    );
    expect(output).toMatch(/ALTER TABLE DROP TABLE 128160$/);
    expect(sql).toContain("PARTITION BY RANGE (created_at)");
    expect(sql).toContain("DETACH PARTITION events_2026_01 CONCURRENTLY");
  });
});

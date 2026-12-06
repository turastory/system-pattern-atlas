import { describe, expect, it } from "vitest";

import {
  createPartitionSql,
  monthlyPartitions,
  partitionsTouched,
} from "@/snippets/table-partitioning/partitions";

const year = monthlyPartitions("events", "2026-01", 12);

describe("table-partitioning partitions", () => {
  it("names one partition per month with an exclusive upper bound", () => {
    expect(year).toHaveLength(12);
    expect(year[0]).toEqual({ name: "events_2026_01", from: "2026-01-01", to: "2026-02-01" });
    expect(year[11]).toEqual({ name: "events_2026_12", from: "2026-12-01", to: "2027-01-01" });
    for (let i = 1; i < year.length; i++) expect(year[i]!.from).toBe(year[i - 1]!.to);
  });

  it("writes the DDL PostgreSQL accepts", () => {
    expect(createPartitionSql("events", year[2]!)).toBe(
      "CREATE TABLE events_2026_03 PARTITION OF events FOR VALUES FROM ('2026-03-01') TO ('2026-04-01')",
    );
  });

  it("touches only the partitions a key range overlaps", () => {
    expect(partitionsTouched(year, "2026-03-01", "2026-04-01").map((p) => p.name)).toEqual([
      "events_2026_03",
    ]);
    expect(partitionsTouched(year, "2026-03-01", "2026-03-08")).toHaveLength(1);
    // The upper bound is exclusive: a range ending at April 1 does not reach April.
    expect(partitionsTouched(year, "2026-03-20", "2026-04-01 00:00:01").map((p) => p.name)).toEqual(
      ["events_2026_03", "events_2026_04"],
    );
    expect(partitionsTouched(year, "2026-12-30")).toHaveLength(1);
  });

  it("touches every partition without a condition on the key", () => {
    expect(partitionsTouched(year)).toHaveLength(12);
  });

  it("rejects a malformed month", () => {
    expect(() => monthlyPartitions("events", "2026-13", 1)).toThrow();
    expect(() => monthlyPartitions("events", "2026/01", 1)).toThrow();
  });
});

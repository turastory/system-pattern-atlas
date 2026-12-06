import { describe, expect, it } from "vitest";

import {
  DELETE_FLAT,
  DROP_PARTITION,
  GENERIC,
  MISSING,
  MONTH,
  NOKEY,
  PLAN_TIME_PARTITIONS,
  ROWS,
  ROWS_PER_PARTITION,
  RUNTIME,
  SNIPPET_OUTPUT,
  UNIQUE,
} from "@/entities/pattern/catalog/table-partitioning/simulation";

describe("table-partitioning recorded runs", () => {
  it("routed every row to one of twelve monthly partitions", () => {
    expect(ROWS_PER_PARTITION).toHaveLength(12);
    expect(ROWS_PER_PARTITION.reduce((a, b) => a + b)).toBe(ROWS);
  });

  it("removed January with dead tuples by DELETE and none by dropping the partition", () => {
    expect(DELETE_FLAT.rows).toBe(ROWS_PER_PARTITION[0]);
    expect(DROP_PARTITION.rows).toBe(DELETE_FLAT.rows);
    expect(DELETE_FLAT.deadTuples).toBe(DELETE_FLAT.rows);
    expect(DROP_PARTITION.deadTuples).toBe(0);
    expect(DELETE_FLAT.bytesBeforeAfter[0]).toBe(DELETE_FLAT.bytesBeforeAfter[1]);
    expect(DELETE_FLAT.bytesAfterVacuum).toBe(DELETE_FLAT.bytesBeforeAfter[0]);
    expect(DELETE_FLAT.walBytes).toBeGreaterThan(100 * DROP_PARTITION.walBytes);
    expect(DROP_PARTITION.detachMs + DROP_PARTITION.dropMs).toBeLessThan(DELETE_FLAT.ms);
  });

  it("pruned to March with the key and read all twelve without it", () => {
    expect(MONTH.partitioned.scanned).toBe(1);
    expect(PLAN_TIME_PARTITIONS).toBe(1);
    expect(GENERIC).toEqual({ subplansRemoved: 11, partitionsInPlan: 1 });
    expect(RUNTIME.neverExecuted).toBe(11);
    expect(NOKEY.partitioned.scanned).toBe(12);
    expect(NOKEY.partitioned.buffers).toBeGreaterThan(NOKEY.flat.buffers);
    // The flat table's index read fewer blocks for March than the partition's scan.
    expect(MONTH.flat.buffers).toBeLessThan(MONTH.partitioned.buffers);
  });

  it("enforced the primary key rule and refused rows without a partition", () => {
    expect(UNIQUE.pkWithoutKey).toContain("must include all partitioning columns");
    expect(UNIQUE.duplicateFlat).toContain("duplicate key value");
    expect(UNIQUE.duplicatePartitioned).toBe("ok");
    expect(UNIQUE.rowsWithId).toBe(2);
    expect(MISSING.insertPastLast).toContain("no partition of relation");
    expect(MISSING.insertWithDefault).toBe("ok");
    expect(MISSING.defaultRows).toBe(1);
    expect(MISSING.detachWithDefault).toContain("default partition exists");
  });

  it("ran the SQL snippet", () => {
    expect(SNIPPET_OUTPUT).toContain("Subplans Removed: 3");
  });
});

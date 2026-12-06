import { describe, expect, it } from "vitest";

import {
  DEPTHS,
  DRIFT,
  INDEXES,
  KEYSET_RUNS,
  OFFSET_RUNS,
  recorded,
  TIEBREAK,
} from "@/entities/pattern/catalog/keyset-pagination/simulation";

describe("keyset-pagination recorded runs", () => {
  it("reads the skipped rows with OFFSET and one page with keyset", () => {
    OFFSET_RUNS.forEach((run, index) =>
      expect(run.rowsRead).toBe(Math.min(DEPTHS[index]! + 20, 1_000_000)),
    );
    for (const run of KEYSET_RUNS) {
      expect(run.rowsRead).toBe(20);
      expect(run.buffers).toBeLessThanOrEqual(5);
    }
    expect(OFFSET_RUNS.at(-1)!.execMs).toBeGreaterThan(1000 * KEYSET_RUNS.at(-1)!.execMs);
    for (const depth of DEPTHS.slice(1))
      expect(recorded(`ks/keyset-${depth}`, "same_rows_as_offset").value).toBe("true");
  });

  it("repeats rows after an insert and loses rows after a delete with OFFSET only", () => {
    const [insertOffset, deleteOffset, insertKeyset, deleteKeyset] = DRIFT;
    expect(insertOffset!.duplicates).toBe(5);
    expect(deleteOffset!.skipped).toBe(5);
    expect(insertKeyset!.duplicates).toBe(0);
    expect(deleteKeyset!.skipped).toBe(0);
    expect(insertOffset!.page2.slice(0, 5)).toEqual(insertOffset!.page1.slice(15));
  });

  it("misses rows of the same second without a tiebreaker", () => {
    expect(TIEBREAK.map((run) => run.rowsSeen)).toEqual([1000, 1000]);
    expect(TIEBREAK[0]!.skipped).toBe(48);
    expect(TIEBREAK[1]!.skipped).toBe(0);
  });

  it("needs an index in the sort order", () => {
    expect(INDEXES.map((item) => item.shape)).toEqual([
      { scan: "Parallel Seq Scan", sort: "Sort" },
      { scan: "Index Scan", sort: "Incremental Sort" },
      { scan: "Index Scan" },
    ]);
    const [none, createdOnly, composite] = INDEXES;
    expect(none!.buffers).toBeGreaterThan(1000 * composite!.buffers);
    expect(createdOnly!.buffers).toBeGreaterThan(composite!.buffers);
  });
});

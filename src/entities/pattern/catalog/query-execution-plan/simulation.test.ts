import { describe, expect, it } from "vitest";

import {
  mysqlAnalyze,
  mysqlExplain,
  num,
  planNodes,
  planValue,
  recorded,
  RUN,
  SCANS,
  SELECTIVITY,
  STALE,
} from "@/entities/pattern/catalog/query-execution-plan/simulation";

describe("query-execution-plan recorded plans", () => {
  it("plans without executing, then executes with actual rows and loops", () => {
    expect(planNodes(RUN.explain).map((n) => n.nodeType)).toEqual(["Gather", "Parallel Seq Scan"]);
    expect(planNodes(RUN.explain)[0]!.actualRows).toBeUndefined();
    const [gather, scan] = planNodes(RUN.analyze);
    expect(gather!.actualRows).toBe(100);
    expect(scan!.loops).toBe(3);
    expect(Number(planValue(RUN.analyze, /Rows Removed by Filter: (\d+)/)) * scan!.loops).toBe(
      999_900,
    );
  });

  it("really runs a DELETE under EXPLAIN ANALYZE, undone by ROLLBACK", () => {
    expect(num(RUN.dml, "count_after_explain")).toBe(100);
    expect(num(RUN.dml, "count_in_transaction")).toBe(0);
    expect(num(RUN.dml, "count_after_rollback")).toBe(100);
  });

  it("reads fewer buffers with an index and fewest with an index-only scan", () => {
    expect(SCANS.map((s) => s.node.nodeType)).toEqual([
      "Parallel Seq Scan",
      "Bitmap Heap Scan",
      "Index Only Scan",
    ]);
    const [seq, bitmap, only] = SCANS;
    expect(seq!.buffers).toBeGreaterThan(100 * bitmap!.buffers);
    expect(only!.buffers).toBeLessThan(bitmap!.buffers);
    expect(planValue(RUN.indexOnly, /Heap Fetches: (\d+)/)).toBe("0");
  });

  it("flips from index to sequential scan as the value gets common", () => {
    expect(SELECTIVITY.map((s) => s.node.nodeType)).toEqual([
      "Index Scan",
      "Index Scan",
      "Seq Scan",
    ]);
    for (const s of SELECTIVITY) {
      const ratio = (s.node.actualRows ?? 0) / s.node.estimatedRows;
      expect(ratio).toBeGreaterThan(0.5);
      expect(ratio).toBeLessThan(2);
    }
  });

  it("joins with a nested loop on stale statistics and a hash join after ANALYZE", () => {
    const [before, after] = STALE;
    expect(before!.nodes[0]).toMatchObject({
      nodeType: "Nested Loop",
      estimatedRows: 1,
      actualRows: 100_000,
    });
    expect(before!.nodes.find((n) => n.loops > 1)?.loops).toBe(100_000);
    expect(after!.nodes[0]!.nodeType).toBe("Hash Join");
    expect(before!.execMs).toBeGreaterThan(after!.execMs);
    expect(recorded(RUN.staleBefore, "stats").note).toContain("most_common_vals={shipped}");
  });

  it("shows the same reading on MySQL 8.4", () => {
    expect(mysqlExplain(RUN.myNoIndex)).toMatchObject({ type: "ALL", key: "NULL" });
    expect(mysqlExplain(RUN.myIndex)).toMatchObject({ type: "ref", rows: 100 });
    const shipped = mysqlAnalyze(RUN.myShipped);
    expect(shipped.actualRows).toBe(959_040);
    expect(shipped.estimatedRows).toBeLessThan(shipped.actualRows / 1.5);
    expect(mysqlAnalyze(RUN.myShippedScan).ms).toBeLessThan(shipped.ms);
  });
});

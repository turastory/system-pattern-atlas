import { describe, expect, it } from "vitest";

import { findings, flattenPlan, type ExplainJson } from "@/snippets/query-execution-plan/planCheck";

// The plans of two recorded runs, trimmed to the fields planCheck reads.
const seqScan: ExplainJson = {
  Plan: {
    "Node Type": "Gather",
    "Plan Rows": 100,
    "Actual Rows": 100,
    "Actual Loops": 1,
    "Shared Hit Blocks": 14147,
    "Shared Read Blocks": 3095,
    Plans: [
      {
        "Node Type": "Seq Scan",
        "Parallel Aware": true,
        "Relation Name": "orders",
        "Plan Rows": 42,
        "Actual Rows": 33,
        "Actual Loops": 3,
        "Rows Removed by Filter": 333300,
        "Shared Hit Blocks": 14147,
        "Shared Read Blocks": 3095,
      },
    ],
  },
  "Execution Time": 13.66,
};

const staleJoin: ExplainJson = {
  Plan: {
    "Node Type": "Nested Loop",
    "Plan Rows": 1,
    "Actual Rows": 100000,
    "Actual Loops": 1,
    "Shared Hit Blocks": 300718,
    Plans: [
      {
        "Node Type": "Index Scan",
        "Relation Name": "orders_stale",
        "Index Name": "orders_stale_status",
        "Plan Rows": 1,
        "Actual Rows": 100000,
        "Actual Loops": 1,
      },
      {
        "Node Type": "Index Scan",
        "Relation Name": "customers",
        "Index Name": "customers_pkey",
        "Plan Rows": 1,
        "Actual Rows": 1,
        "Actual Loops": 100000,
      },
    ],
  },
};

describe("reading a PostgreSQL plan", () => {
  it("multiplies per-loop rows by loops, keeps buffers as totals", () => {
    const [gather, scan] = flattenPlan(seqScan);
    expect(gather).toMatchObject({ depth: 0, nodeType: "Gather", actualRows: 100, buffers: 17242 });
    expect(scan).toMatchObject({
      depth: 1,
      nodeType: "Parallel Seq Scan",
      on: "orders",
      loops: 3,
      actualRows: 99,
      removedByFilter: 999900,
      buffers: 17242,
    });
  });

  it("flags a scan whose filter drops almost every row", () => {
    expect(findings(flattenPlan(seqScan)).map((f) => [f.kind, f.node.nodeType])).toEqual([
      ["filtered-scan", "Parallel Seq Scan"],
    ]);
  });

  it("flags the nodes planned from a stale estimate", () => {
    const rows = flattenPlan(staleJoin);
    expect(rows[2]).toMatchObject({ on: "customers using customers_pkey", loops: 100000 });
    const found = findings(rows);
    expect(found.map((f) => f.node.on ?? f.node.nodeType)).toEqual([
      "Nested Loop",
      "orders_stale using orders_stale_status",
    ]);
    expect(found[0]).toMatchObject({ kind: "misestimate", ratio: 100000 });
  });

  it("has nothing to compare without ANALYZE", () => {
    const rows = flattenPlan({ Plan: { "Node Type": "Seq Scan", "Plan Rows": 42 } });
    expect(rows[0]!.actualRows).toBeUndefined();
    expect(findings(rows)).toEqual([]);
  });
});

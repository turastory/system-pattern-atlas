/**
 * Reads a PostgreSQL plan from `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` and points at the nodes
 * worth a second look.
 *
 * - `flattenPlan` walks the plan tree from the top node down and gives one row per node: its
 *   type, the planner's row estimate, the rows it really returned and its buffers.
 * - PostgreSQL reports `Plan Rows` and `Actual Rows` per execution of a node. A node inside a
 *   nested loop runs once per outer row, and a parallel scan once per process, so the totals are
 *   those values times `Actual Loops`. Buffers are already totals.
 * - PostgreSQL 17 rounds the per-execution rows to whole numbers, so a total can be off by a few
 *   rows (33 x 3 = 99 under a Gather that returned 100). A parallel scan's `Plan Rows` counts the
 *   leader as part of a process, so its total can be larger than the Gather's estimate.
 * - `findings` flags nodes whose estimate is off by `factor` or more in either direction, and
 *   scans whose filter threw away most of the rows they read.
 *
 * The recorded query-execution-plan runs on this page read their plans with this file.
 */
export interface PlanNode {
  readonly "Node Type": string;
  readonly "Parallel Aware"?: boolean;
  readonly "Relation Name"?: string;
  readonly "Index Name"?: string;
  readonly "Plan Rows": number;
  readonly "Actual Rows"?: number;
  readonly "Actual Loops"?: number;
  readonly "Rows Removed by Filter"?: number;
  readonly "Shared Hit Blocks"?: number;
  readonly "Shared Read Blocks"?: number;
  readonly Plans?: readonly PlanNode[];
}

/** One element of the JSON array that EXPLAIN (FORMAT JSON) returns. */
export interface ExplainJson {
  readonly Plan: PlanNode;
  readonly "Execution Time"?: number;
}

export interface NodeRow {
  readonly depth: number;
  readonly nodeType: string;
  /** Table or index the node reads, when it reads one. */
  readonly on?: string;
  readonly loops: number;
  /** Estimated rows over all loops. */
  readonly estimatedRows: number;
  /** Rows returned over all loops; undefined without ANALYZE. */
  readonly actualRows?: number;
  readonly removedByFilter: number;
  /** Shared buffers hit plus read, over all loops (EXPLAIN reports these as totals). */
  readonly buffers: number;
}

export function flattenPlan(explain: ExplainJson): NodeRow[] {
  const rows: NodeRow[] = [];
  const visit = (node: PlanNode, depth: number) => {
    const loops = node["Actual Loops"] ?? 1;
    const relation = node["Relation Name"];
    const index = node["Index Name"];
    rows.push({
      depth,
      nodeType: `${node["Parallel Aware"] ? "Parallel " : ""}${node["Node Type"]}`,
      ...(relation || index ? { on: [relation, index].filter(Boolean).join(" using ") } : {}),
      loops,
      estimatedRows: node["Plan Rows"] * loops,
      ...(node["Actual Rows"] === undefined ? {} : { actualRows: node["Actual Rows"] * loops }),
      removedByFilter: (node["Rows Removed by Filter"] ?? 0) * loops,
      buffers: (node["Shared Hit Blocks"] ?? 0) + (node["Shared Read Blocks"] ?? 0),
    });
    for (const child of node.Plans ?? []) visit(child, depth + 1);
  };
  visit(explain.Plan, 0);
  return rows;
}

export type Finding =
  | { readonly kind: "misestimate"; readonly node: NodeRow; readonly ratio: number }
  | { readonly kind: "filtered-scan"; readonly node: NodeRow; readonly removedShare: number };

/**
 * Nodes whose estimate is `factor` times too high or too low, and scans that removed at least
 * `removedShare` of the rows they read with a filter (an index on the filter column may help).
 */
export function findings(rows: readonly NodeRow[], factor = 10, removedShare = 0.9): Finding[] {
  const found: Finding[] = [];
  for (const node of rows) {
    if (node.actualRows === undefined) continue;
    const ratio = Math.max(node.actualRows, 1) / Math.max(node.estimatedRows, 1);
    if (ratio >= factor || ratio <= 1 / factor) found.push({ kind: "misestimate", node, ratio });
    const read = node.actualRows + node.removedByFilter;
    if (node.removedByFilter > 0 && node.removedByFilter / read >= removedShare)
      found.push({ kind: "filtered-scan", node, removedShare: node.removedByFilter / read });
  }
  return found;
}

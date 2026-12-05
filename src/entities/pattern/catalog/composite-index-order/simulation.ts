import { type Condition, planIndexScan } from "@/snippets/composite-index-order/indexPlan";

/**
 * Twenty-four orders (customers 1 to 3, eight days each, status 1 or 2) in a B-tree whose leaves
 * hold four entries each, sorted by the index's columns in order. Each scenario runs one query
 * on one index and lists the steps: a seek (descend from the root to an entry), the entries read
 * in leaf order, and a sort when the index order can't serve ORDER BY. Which conditions bound the
 * range comes from planIndexScan in the snippet, so the scenes and the example code agree.
 *
 * Scenarios:
 * - prefix: (customer_id, status, created_at), customer_id = 2 AND status = 2.
 * - range-first: (customer_id, created_at, status), customer_id = 2 AND created_at >= 5 AND
 *   status = 2. The range on created_at ends the bound; status only filters.
 * - eq-first: (customer_id, status, created_at), the same query. Every entry read matches.
 * - order: customer_id = 2 AND status = 2 ORDER BY created_at DESC LIMIT 2, read backwards.
 * - full-scan: status = 2 AND created_at >= 5, no leading column: every entry is read.
 * - skip-scan: the same query, one seek per customer_id value.
 *
 * Page size and row values are the model's.
 *
 * Thumbnail scenario (range-first above eq-first):
 * - The same query runs on the two column orders.
 * - The upper run reads four entries of customer 2 and keeps two.
 * - The lower run reads only the two it keeps.
 */

export type Column = "customer_id" | "status" | "created_at";

export const ENTRIES_PER_LEAF = 4;
export const GOOD: readonly Column[] = ["customer_id", "status", "created_at"];
export const RANGE_FIRST: readonly Column[] = ["customer_id", "created_at", "status"];

/** Status per day (1 to 8) for customers 1, 2 and 3. */
const STATUS_BY_DAY = [
  [1, 2, 1, 1, 2, 1, 2, 1],
  [2, 1, 1, 2, 1, 2, 2, 1],
  [1, 1, 2, 1, 2, 1, 1, 2],
] as const;

export interface Row {
  readonly customer_id: number;
  readonly status: number;
  readonly created_at: number;
}

export const ROWS: readonly Row[] = STATUS_BY_DAY.flatMap((days, customer) =>
  days.map((status, day) => ({ customer_id: customer + 1, status, created_at: day + 1 })),
);

export interface Predicate {
  readonly column: Column;
  readonly op: "=" | ">=";
  readonly value: number;
}

export type Scenario = "prefix" | "range-first" | "eq-first" | "order" | "full-scan" | "skip-scan";

interface Query {
  readonly index: readonly Column[];
  readonly where: readonly Predicate[];
  readonly orderBy?: { readonly column: Column; readonly desc: boolean; readonly limit: number };
  readonly isSkipScan?: boolean;
}

const eq = (column: Column, value: number): Predicate => ({ column, op: "=", value });
const since = (value: number): Predicate => ({ column: "created_at", op: ">=", value });

export const QUERIES: Record<Scenario, Query> = {
  prefix: { index: GOOD, where: [eq("customer_id", 2), eq("status", 2)] },
  "range-first": {
    index: RANGE_FIRST,
    where: [eq("customer_id", 2), since(5), eq("status", 2)],
  },
  "eq-first": { index: GOOD, where: [eq("customer_id", 2), eq("status", 2), since(5)] },
  order: {
    index: GOOD,
    where: [eq("customer_id", 2), eq("status", 2)],
    orderBy: { column: "created_at", desc: true, limit: 2 },
  },
  "full-scan": { index: GOOD, where: [eq("status", 2), since(5)] },
  "skip-scan": { index: GOOD, where: [eq("status", 2), since(5)], isSkipScan: true },
};

export type Step =
  | { readonly kind: "seek"; readonly entry: number }
  | { readonly kind: "read"; readonly entry: number; readonly isMatch: boolean }
  | { readonly kind: "sort"; readonly rows: number };

export interface Trace {
  readonly scenario: Scenario;
  readonly index: readonly Column[];
  /** Index entries in leaf order. */
  readonly entries: readonly Row[];
  readonly accessColumns: readonly string[];
  readonly filterColumns: readonly string[];
  readonly steps: readonly Step[];
  readonly seeks: number;
  readonly reads: number;
  readonly matches: number;
  readonly isSorted: boolean;
}

const holds = (row: Row, predicate: Predicate) =>
  predicate.op === "="
    ? row[predicate.column] === predicate.value
    : row[predicate.column] >= predicate.value;

export function entriesOf(index: readonly Column[]): Row[] {
  return ROWS.toSorted((a, b) => {
    for (const column of index) if (a[column] !== b[column]) return a[column] - b[column];
    return 0;
  });
}

/** Positions of the entries inside the range the access predicates bound (contiguous). */
function range(entries: readonly Row[], access: readonly Predicate[]): number[] {
  return entries.flatMap((row, position) =>
    access.every((predicate) => holds(row, predicate)) ? [position] : [],
  );
}

export function run(scenario: Scenario): Trace {
  const query = QUERIES[scenario];
  const entries = entriesOf(query.index);
  const kinds: Record<string, Condition> = Object.fromEntries(
    query.where.map((predicate) => [predicate.column, predicate.op === "=" ? "eq" : "range"]),
  );
  const leading = query.index[0]!;
  // A skip scan bounds each search as if the leading column had an equality condition.
  const plan = planIndexScan(
    query.index,
    query.isSkipScan ? { ...kinds, [leading]: "eq" } : kinds,
    query.orderBy ? [query.orderBy.column] : [],
  );
  const access = query.where.filter((predicate) => plan.accessColumns.includes(predicate.column));
  const isMatch = (row: Row) => query.where.every((predicate) => holds(row, predicate));
  const steps: Step[] = [];
  const read = (position: number) =>
    steps.push({ kind: "read", entry: position, isMatch: isMatch(entries[position]!) });

  if (query.isSkipScan) {
    const values = [...new Set(entries.map((row) => row[leading]))];
    for (const value of values) {
      const positions = range(entries, [...access, eq(leading, value)]);
      if (positions.length === 0) continue;
      steps.push({ kind: "seek", entry: positions[0]! });
      positions.forEach(read);
    }
  } else if (plan.accessColumns.length === 0) {
    entries.forEach((_, position) => read(position));
  } else {
    const positions = range(entries, access);
    const order = query.orderBy;
    if (order && plan.isSortAvoided) {
      const ordered = order.desc ? positions.toReversed() : positions;
      steps.push({ kind: "seek", entry: ordered[0]! });
      let kept = 0;
      for (const position of ordered) {
        if (kept === order.limit) break;
        read(position);
        if (isMatch(entries[position]!)) kept += 1;
      }
    } else {
      steps.push({ kind: "seek", entry: positions[0]! });
      positions.forEach(read);
      if (order) steps.push({ kind: "sort", rows: positions.length });
    }
  }

  const reads = steps.filter((step) => step.kind === "read");
  return {
    scenario,
    index: query.index,
    entries,
    accessColumns: plan.accessColumns,
    filterColumns: plan.filterColumns,
    steps,
    seeks: steps.filter((step) => step.kind === "seek").length,
    reads: reads.length,
    matches: reads.filter((step) => step.isMatch).length,
    isSorted: steps.some((step) => step.kind === "sort"),
  };
}

/** Loop timing: up to 700 ms a step, the whole run within 6 s, then a hold on the outcome. */
export const STEP_MS = 700;
export const MAX_PLAY_MS = 6_000;
export const HOLD_MS = 2_600;

export function stepMsOf(trace: Trace): number {
  return Math.min(STEP_MS, MAX_PLAY_MS / trace.steps.length);
}

export const THUMBNAIL_SCENARIO = {
  stepMs: 600,
  holdMs: 1_800,
  /** Steps of the longer run (range-first: one seek, four reads). */
  steps: 5,
  get periodMs() {
    return this.steps * this.stepMs + this.holdMs;
  },
  /** Reduced motion: both runs finished. */
  get stillAtMs() {
    return this.steps * this.stepMs;
  },
};

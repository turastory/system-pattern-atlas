/**
 * Twelve orders (id 1 to 12, customers A, B, C in turn) in a PostgreSQL heap of three pages of
 * four rows, in insert order, with a B-tree on customer_id: one root page and three leaves of
 * four entries sorted by (customer_id, id). The query is
 * SELECT customer_id, amount FROM orders WHERE customer_id = 'B'. Each scenario is a list of page
 * reads; the scene lights one per step.
 *
 * Scenarios:
 * - index-scan: the index has customer_id only, so every match is read again from the heap.
 * - covering: the index also stores amount (INCLUDE), and every heap page is all-visible.
 * - by-payload: WHERE amount = ? can't use amount as a search key, so every leaf is read.
 * - vm-empty: Index Only Scan before any VACUUM: no page is all-visible, so every match is
 *   still checked in the heap (Heap Fetches 4).
 * - vm-one-changed: after VACUUM and one UPDATE: only the changed page is checked (Heap Fetches 1).
 *
 * The rule for heap visits follows the PostgreSQL docs: an Index Only Scan returns an entry
 * without visiting the heap only when its page's visibility map bit is set. Page sizes and the
 * two-level tree are the model's.
 *
 * Thumbnail scenario (index-scan and covering side by side):
 * - The same query runs on an index without amount (top) and one with it (bottom).
 * - The top run hops from the index leaf down to the heap for every match.
 * - The bottom run stops at the leaf.
 */

export const ROWS_PER_PAGE = 4;
export const INSERT_ORDER = [5, 9, 2, 11, 7, 1, 12, 4, 8, 3, 10, 6] as const;
export const CUSTOMER = "B";
/** The row updated after VACUUM in vm-one-changed. */
export const UPDATED_ID = 8;

export type Scenario = "index-scan" | "covering" | "by-payload" | "vm-empty" | "vm-one-changed";

export interface Row {
  readonly id: number;
  readonly customer: string;
}

export function rowOf(id: number): Row {
  return { id, customer: "ABC"[(id - 1) % 3]! };
}

export type Structure = "root" | "leaf" | "heap";

export interface PageRead {
  readonly structure: Structure;
  readonly page: number;
  /** Ids taken from the page in this read. */
  readonly ids: readonly number[];
}

export interface Trace {
  readonly scenario: Scenario;
  /** The index stores amount, so it can answer the query alone. */
  readonly hasPayload: boolean;
  /** The plan is an Index Only Scan, which consults the visibility map. */
  readonly indexOnly: boolean;
  readonly heap: readonly (readonly Row[])[];
  readonly leaves: readonly (readonly Row[])[];
  /** Visibility map bit per heap page: all-visible. */
  readonly allVisible: readonly boolean[];
  readonly reads: readonly PageRead[];
  /** Heap pages visited for rows the index had found. */
  readonly heapFetches: number;
}

const chunk = (rows: readonly Row[]) =>
  Array.from({ length: Math.ceil(rows.length / ROWS_PER_PAGE) }, (_, index) =>
    rows.slice(index * ROWS_PER_PAGE, (index + 1) * ROWS_PER_PAGE),
  );

export const HEAP = chunk(INSERT_ORDER.map(rowOf));
export const LEAVES = chunk(
  INSERT_ORDER.map(rowOf).sort((a, b) => a.customer.localeCompare(b.customer) || a.id - b.id),
);

const heapPageOf = (id: number) => HEAP.findIndex((page) => page.some((row) => row.id === id));

function visibility(scenario: Scenario): boolean[] {
  if (scenario === "vm-empty" || scenario === "index-scan") return HEAP.map(() => false);
  if (scenario === "vm-one-changed")
    return HEAP.map((_, index) => index !== heapPageOf(UPDATED_ID));
  return HEAP.map(() => true);
}

export function run(scenario: Scenario): Trace {
  const hasPayload = scenario !== "index-scan";
  const indexOnly = hasPayload;
  const allVisible = visibility(scenario);
  const reads: PageRead[] = [];
  let heapFetches = 0;

  if (scenario === "by-payload") {
    // No search key to descend by: read every leaf from the left and filter on amount.
    reads.push({ structure: "root", page: 0, ids: [] });
    LEAVES.forEach((_, page) => reads.push({ structure: "leaf", page, ids: [] }));
  } else {
    const leaf = LEAVES.findIndex((page) => page.some((row) => row.customer === CUSTOMER));
    const matches = LEAVES[leaf]!.filter((row) => row.customer === CUSTOMER);
    reads.push({ structure: "root", page: 0, ids: [] });
    reads.push({ structure: "leaf", page: leaf, ids: matches.map((row) => row.id) });
    for (const row of matches) {
      const page = heapPageOf(row.id);
      const mustVisit = !indexOnly || !allVisible[page];
      if (!mustVisit) continue;
      heapFetches += 1;
      reads.push({ structure: "heap", page, ids: [row.id] });
    }
  }
  return {
    scenario,
    hasPayload,
    indexOnly,
    heap: HEAP,
    leaves: LEAVES,
    allVisible,
    reads,
    heapFetches: indexOnly ? heapFetches : 0,
  };
}

/** Loop time per page read and the hold at the end, in ms. */
export const STEP_MS = 800;
export const HOLD_MS = 2_600;

export const THUMBNAIL_SCENARIO = {
  stepMs: 600,
  holdMs: 1_800,
  /** Reads of the longer run (index-scan). */
  reads: 6,
  get periodMs() {
    return this.reads * this.stepMs + this.holdMs;
  },
  /** Reduced motion: both runs finished. */
  get stillAtMs() {
    return this.reads * this.stepMs;
  },
};

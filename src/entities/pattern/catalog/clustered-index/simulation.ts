/**
 * Twelve orders (id 1 to 12, customers A, B, C in turn) stored in the two layouts of the snippet
 * (clusteredTable.ts): a PostgreSQL heap with a primary key index beside it, and an InnoDB
 * clustered index whose leaves hold the rows. Pages hold four rows. Each scenario is a list of
 * frames: the pages of the index lane and the data lane, which pages the current step reads,
 * and a caption.
 *
 * Scenarios:
 * - heap-range: PostgreSQL, WHERE id BETWEEN 5 AND 7 through orders_pkey, rows in insert order.
 * - clustered-range: InnoDB, the same range read from the PRIMARY leaves.
 * - secondary: InnoDB, SELECT amount WHERE customer = 'B' through the customer index, then
 *   each id again from the PRIMARY root.
 * - insert: InnoDB, ids inserted in a scrambled order (like random UUIDs) split leaves.
 * - cluster: PostgreSQL, the heap before CLUSTER, after CLUSTER by customer, then after three
 *   new rows.
 *
 * Thumbnail scenario (heap-range and clustered-range side by side):
 * - The same twelve rows sit in a heap (top) and in clustered leaves (bottom).
 * - One id range lights the pages it reads, one per step.
 * - The heap lights three scattered pages; the clustered index lights one leaf.
 */
import {
  ClusteredTable,
  HeapTable,
  type PageRead,
  type Row,
  type Structure,
} from "@/snippets/clustered-index/clusteredTable";

export const ROWS_PER_PAGE = 4;
/** The order the twelve rows were inserted in. */
export const INSERT_ORDER = [5, 9, 2, 11, 7, 1, 12, 4, 8, 3, 10, 6] as const;
/** Ids arriving in no particular order, as random keys do. */
export const SCRAMBLED_ORDER = [8, 3, 11, 6, 1, 10, 4, 12, 2, 7, 9, 5] as const;
export const RANGE = { from: 5, to: 7 } as const;
export const CUSTOMER = "B";
/** Rows inserted after CLUSTER. */
export const LATER_IDS = [13, 14, 15] as const;

export type Scenario = "heap-range" | "clustered-range" | "secondary" | "insert" | "cluster";

export function rowOf(id: number): Row {
  return { id, customer: "ABC"[(id - 1) % 3]! };
}

export interface PageView {
  readonly structure: Structure;
  readonly page: number;
  /** Rows on a data page; empty on an index page, which is drawn as a labelled box. */
  readonly rows: readonly Row[];
  /** Read in this frame. */
  readonly lit: boolean;
  /** Ids this frame takes from the page (or just inserted into it). */
  readonly marked: readonly number[];
}

export type Caption =
  | {
      readonly kind: "read";
      readonly structure: Structure;
      readonly page: number;
      readonly ids: readonly number[];
    }
  | { readonly kind: "insert"; readonly id: number; readonly split: boolean }
  | { readonly kind: "cluster-before" }
  | { readonly kind: "cluster-sorted" }
  | { readonly kind: "cluster-later" };

export interface Frame {
  readonly index: readonly PageView[];
  readonly data: readonly PageView[];
  readonly caption: Caption;
  /** Page reads so far in a lookup scenario. */
  readonly reads: number;
  /** Pages holding customer B rows, in the cluster scenario. */
  readonly customerPages: readonly number[];
}

export interface Trace {
  readonly scenario: Scenario;
  /** Heap (PostgreSQL) or clustered leaves (InnoDB). */
  readonly layout: "heap" | "clustered";
  readonly frames: readonly Frame[];
  /** Cell text shows the customer letter too. */
  readonly showCustomer: boolean;
}

const page = (
  structure: Structure,
  index: number,
  rows: readonly Row[],
  lit: boolean,
  marked: readonly number[] = [],
): PageView => ({ structure, page: index, rows, lit, marked });

function lookupFrames(
  indexPages: readonly Structure[],
  dataStructure: Structure,
  dataPages: readonly (readonly Row[])[],
  reads: readonly PageRead[],
): Frame[] {
  return reads.map((read, step) => ({
    index: indexPages.map((structure) =>
      page(
        structure,
        0,
        [],
        read.structure === structure,
        read.structure === structure ? read.ids : [],
      ),
    ),
    data: dataPages.map((rows, index) =>
      page(
        dataStructure,
        index,
        rows,
        read.structure === dataStructure && read.page === index,
        read.structure === dataStructure && read.page === index ? read.ids : [],
      ),
    ),
    caption: { kind: "read", structure: read.structure, page: read.page, ids: read.ids },
    reads: step + 1,
    customerPages: [],
  }));
}

function filledHeap(): HeapTable {
  const heap = new HeapTable(ROWS_PER_PAGE);
  for (const id of INSERT_ORDER) heap.insert(rowOf(id));
  return heap;
}

function filledClustered(order: readonly number[]): ClusteredTable {
  const table = new ClusteredTable(ROWS_PER_PAGE);
  for (const id of order) table.insert(rowOf(id));
  return table;
}

const byCustomerThenId = (a: Row, b: Row) => a.customer.localeCompare(b.customer) || a.id - b.id;

export function run(scenario: Scenario): Trace {
  switch (scenario) {
    case "heap-range": {
      const heap = filledHeap();
      const { reads } = heap.rangeById(RANGE.from, RANGE.to);
      return {
        scenario,
        layout: "heap",
        showCustomer: false,
        frames: lookupFrames(["pk-index"], "heap", heap.heapPages(), reads),
      };
    }
    case "clustered-range": {
      const table = filledClustered(INSERT_ORDER);
      const { reads } = table.rangeById(RANGE.from, RANGE.to);
      return {
        scenario,
        layout: "clustered",
        showCustomer: false,
        frames: lookupFrames(["primary-root"], "primary-leaf", table.leafPages(), reads),
      };
    }
    case "secondary": {
      const table = filledClustered(INSERT_ORDER);
      const { reads } = table.bySecondary(CUSTOMER, false);
      return {
        scenario,
        layout: "clustered",
        showCustomer: true,
        frames: lookupFrames(
          ["secondary", "primary-root"],
          "primary-leaf",
          table.leafPages(),
          reads,
        ),
      };
    }
    case "insert": {
      const table = new ClusteredTable(ROWS_PER_PAGE);
      const frames = SCRAMBLED_ORDER.map((id): Frame => {
        const before = table.splits();
        table.insert(rowOf(id));
        const leaves = table.leafPages().map((rows) => [...rows]);
        const at = table.leafOf(id);
        return {
          index: [],
          data: leaves.map((rows, index) =>
            page("primary-leaf", index, rows, index === at, index === at ? [id] : []),
          ),
          caption: { kind: "insert", id, split: table.splits() > before },
          reads: 0,
          customerPages: [],
        };
      });
      return { scenario, layout: "clustered", showCustomer: false, frames };
    }
    case "cluster": {
      const heap = filledHeap();
      const isCustomer = (row: Row) => row.customer === CUSTOMER;
      const snapshot = (caption: Caption): Frame => {
        const pages = heap.pagesWith(isCustomer);
        return {
          index: [],
          data: heap.heapPages().map((rows, index) =>
            page(
              "heap",
              index,
              [...rows],
              pages.includes(index),
              rows.filter(isCustomer).map((row) => row.id),
            ),
          ),
          caption,
          reads: 0,
          customerPages: pages,
        };
      };
      const frames = [snapshot({ kind: "cluster-before" })];
      heap.cluster(byCustomerThenId);
      frames.push(snapshot({ kind: "cluster-sorted" }));
      for (const id of LATER_IDS) heap.insert(rowOf(id));
      frames.push(snapshot({ kind: "cluster-later" }));
      return { scenario, layout: "heap", showCustomer: true, frames };
    }
  }
}

/** Share of leaf slots used, in percent, rounded. */
export function fillPercent(frame: Frame): number {
  const used = frame.data.reduce((sum, view) => sum + view.rows.length, 0);
  return frame.data.length === 0
    ? 0
    : Math.round((used / (frame.data.length * ROWS_PER_PAGE)) * 100);
}

/** Loop time per frame and the hold at the end, in ms. */
export function stepMs(scenario: Scenario): number {
  if (scenario === "insert") return 520;
  if (scenario === "cluster") return 1_700;
  return 900;
}
export const HOLD_MS = 2_600;

export const THUMBNAIL_SCENARIO = {
  stepMs: 700,
  holdMs: 1_800,
  /** Frames of the longer run (the heap). */
  frames: 4,
  get periodMs() {
    return this.frames * this.stepMs + this.holdMs;
  },
  /** Reduced motion: both runs finished. */
  get stillAtMs() {
    return this.frames * this.stepMs;
  },
};

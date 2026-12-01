/*
 * Thumbnail scenario (THUMBNAIL below):
 * - Start: 24 orders on PostgreSQL with an index on (customer_id, created_at), three levels
 *   deep; each customer's orders are spread over the table's pages.
 * - Event: WHERE customer_id = 3 AND created_at >= 9 reads the root, one inner page and one leaf,
 *   then fetches each matching row from its table page.
 * - Notice: 3 index pages and 2 table pages answer it, where the same query without the index
 *   reads all 6 table pages and examines all 24 rows.
 */

import { BPlusTree, type Key, type LeafPage } from "@/snippets/b-tree-index/bTree";
import { createRng } from "@/shared/sim/rng";

/**
 * B-tree index simulation: the index (customer_id, created_at) and the primary key (id) of a
 * small orders table, built with the B+Tree from the TypeScript example
 * (src/snippets/b-tree-index/bTree.ts). A query is the list of pages it reads, in order.
 *
 * - PostgreSQL: rows live in a heap in insert order; an index entry points to its heap page, and
 *   matching rows are fetched once per page (bitmap heap scan).
 * - InnoDB: rows live in the primary key B-tree (clustered index); a secondary index entry holds
 *   the primary key, so each match is looked up again from the root of the primary key tree.
 *
 * Real EXPLAIN ANALYZE runs on postgres:17.12 and mysql:8.4.13 are in verifiedRuns.ts.
 */

export type Database = "postgresql" | "mysql";

export const QUERIES = [
  /** WHERE customer_id = ? */
  "customer",
  /** WHERE customer_id = ? AND created_at >= ? */
  "customer-range",
  /** WHERE customer_id = ? ORDER BY created_at DESC LIMIT ? */
  "customer-latest",
  /** SELECT customer_id, created_at ... WHERE customer_id = ? (covering) */
  "customer-covering",
  /** WHERE created_at >= ? AND created_at < ?: not a leftmost prefix, so a full scan */
  "created-only",
  /** WHERE customer_id = ? with no index */
  "no-index",
] as const;
export type Query = (typeof QUERIES)[number];

export type InsertOrder = "sequential" | "random";

export interface SimulationParams {
  readonly db: Database;
  readonly query: Query;
  readonly customers: number;
  readonly ordersPerCustomer: number;
  /** Keys per index page in the model (a real 8 kB or 16 kB page holds hundreds). */
  readonly maxKeysPerPage: number;
  /** PostgreSQL btree storage parameter: percent kept when the rightmost leaf splits. */
  readonly fillfactor: number;
  /** Rows per table page (PostgreSQL heap page or InnoDB clustered leaf). */
  readonly rowsPerTablePage: number;
  readonly customerId: number;
  /** created_at lower bound for customer-range and created-only. */
  readonly createdFrom: number;
  /** created_at upper bound (exclusive) for created-only. */
  readonly createdTo: number;
  readonly limit: number;
  /** Order in which ids are inserted into the primary key (writes view). */
  readonly insertOrder: InsertOrder;
  readonly seed: number;
}

export const DEFAULT_PARAMS: SimulationParams = {
  db: "postgresql",
  query: "customer-range",
  customers: 6,
  ordersPerCustomer: 4,
  maxKeysPerPage: 4,
  fillfactor: 90,
  rowsPerTablePage: 4,
  customerId: 3,
  createdFrom: 9,
  createdTo: 13,
  limit: 2,
  insertOrder: "sequential",
  seed: 7,
};

export const THUMBNAIL: SimulationParams = DEFAULT_PARAMS;

/** An order row. created_at is the id, as in the measured table (one order per second). */
export interface Order {
  readonly id: number;
  readonly customerId: number;
  readonly createdAt: number;
}

export function ordersOf(params: SimulationParams): Order[] {
  return Array.from({ length: params.customers * params.ordersPerCustomer }, (_, index) => {
    const id = index + 1;
    return { id, customerId: (id % params.customers) + 1, createdAt: id };
  });
}

export type Structure = "index" | "primary" | "table";

/** One page read, in order. */
export interface PageRead {
  readonly structure: Structure;
  readonly pageId: number;
  /** Tree level, 0 = root; null for a table page. */
  readonly level: number | null;
}

export interface QueryRun {
  readonly reads: readonly PageRead[];
  /** Ids returned, in output order. */
  readonly rows: readonly number[];
  /** Rows looked at, including those a filter threw away. */
  readonly rowsExamined: number;
  readonly indexPages: number;
  readonly tablePages: number;
  /** True when rows come out of the index already in the requested order. */
  readonly ordered: boolean;
}

export interface Model {
  readonly orders: readonly Order[];
  readonly index: BPlusTree<number>;
  readonly primary: BPlusTree<number>;
}

const indexKey = (order: Order): Key => [order.customerId, order.createdAt, order.id];

export function buildModel(params: SimulationParams): Model {
  const orders = ordersOf(params);
  const options = { maxKeys: params.maxKeysPerPage, fillfactor: params.fillfactor };
  const index = new BPlusTree<number>(options);
  const primary = new BPlusTree<number>(options);
  for (const order of orders) {
    index.insert(indexKey(order), order.id);
    primary.insert([order.id], order.id);
  }
  return { orders, index, primary };
}

const tablePageOf = (id: number, params: SimulationParams) =>
  Math.floor((id - 1) / params.rowsPerTablePage);

/** Root-to-leaf levels of the page ids in a descent. */
function descentReads(
  structure: Structure,
  pageIds: readonly number[],
  height: number,
): PageRead[] {
  return pageIds.map((pageId, at) => ({
    structure,
    pageId,
    level: at < height ? at : height - 1,
  }));
}

export function runQuery(params: SimulationParams, model: Model = buildModel(params)): QueryRun {
  const { index, primary, orders } = model;
  const tablePages = [...new Set(orders.map((order) => tablePageOf(order.id, params)))];

  const fullScan = (match: (order: Order) => boolean): QueryRun => {
    const reads: PageRead[] =
      params.db === "postgresql"
        ? tablePages.map((pageId) => ({ structure: "table" as const, pageId, level: null }))
        : primaryLeafScan();
    return {
      reads,
      rows: orders.filter(match).map((order) => order.id),
      rowsExamined: orders.length,
      indexPages: params.db === "mysql" ? reads.length : 0,
      tablePages: params.db === "postgresql" ? reads.length : 0,
      ordered: false,
    };
  };

  function primaryLeafScan(): PageRead[] {
    const scan = primary.range(null, null);
    return descentReads("primary", scan.pagesRead, primary.height);
  }

  const fetchRows = (ids: readonly number[]): PageRead[] => {
    if (params.db === "postgresql") {
      // Bitmap heap scan: each table page once, in page order.
      const pages = [...new Set(ids.map((id) => tablePageOf(id, params)))].toSorted(
        (a, b) => a - b,
      );
      return pages.map((pageId) => ({ structure: "table", pageId, level: null }));
    }
    // InnoDB: one primary key lookup from the root per matching row.
    return ids.flatMap((id) =>
      descentReads("primary", primary.prefix([id]).pagesRead, primary.height),
    );
  };

  const fromIndex = (
    scan: {
      readonly entries: readonly (readonly [Key, number])[];
      readonly pagesRead: readonly number[];
    },
    { covering = false, ordered = false } = {},
  ): QueryRun => {
    const ids = scan.entries.map(([, id]) => id);
    const indexReads = descentReads("index", scan.pagesRead, index.height);
    const tableReads = covering ? [] : fetchRows(ids);
    return {
      reads: [...indexReads, ...tableReads],
      rows: ids,
      rowsExamined: ids.length,
      indexPages: indexReads.length + (params.db === "mysql" ? tableReads.length : 0),
      tablePages: params.db === "postgresql" ? tableReads.length : 0,
      ordered,
    };
  };

  switch (params.query) {
    case "customer":
      return fromIndex(index.prefix([params.customerId]));
    case "customer-range":
      return fromIndex(
        index.range(
          { key: [params.customerId, params.createdFrom], inclusive: true },
          { key: [params.customerId], inclusive: true },
        ),
      );
    case "customer-latest":
      return fromIndex(index.lastWithPrefix([params.customerId], params.limit), { ordered: true });
    case "customer-covering":
      return fromIndex(index.prefix([params.customerId]), { covering: true });
    case "created-only":
      return fullScan(
        (order) => order.createdAt >= params.createdFrom && order.createdAt < params.createdTo,
      );
    case "no-index":
      return fullScan((order) => order.customerId === params.customerId);
  }
}

/** One page of a tree as the stage draws it. */
export interface PageView {
  readonly id: number;
  readonly leaf: boolean;
  /** Keys as text, columns joined with ":", e.g. "3:9:9" for [3, 9, 9]. */
  readonly keys: readonly string[];
}

/** The tree level by level, root first, pages left to right. */
export function treeLevels(tree: BPlusTree<number>): PageView[][] {
  const levels: PageView[][] = [];
  let current = [tree.root];
  while (current.length > 0) {
    levels.push(
      current.map((page) => ({
        id: page.id,
        leaf: page.kind === "leaf",
        keys: page.keys.map((key) => key.join(":")),
      })),
    );
    current = current.flatMap((page) =>
      page.kind === "inner" ? page.children.map((id) => tree.page(id)) : [],
    );
  }
  return levels;
}

/** After each insert into the primary key: what the write cost and the tree's shape. */
export interface InsertFrame {
  readonly id: number;
  readonly pagesWritten: number;
  readonly splits: number;
  readonly height: number;
  readonly leaves: number;
  /** Keys per leaf over leaf capacity, 0 to 1. */
  readonly leafFill: number;
}

export function insertIds(params: SimulationParams): number[] {
  const ids = ordersOf(params).map((order) => order.id);
  if (params.insertOrder === "sequential") return ids;
  const random = createRng(params.seed);
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j] as number, ids[i] as number];
  }
  return ids;
}

/** Inserts ids in `insertOrder` into an empty primary key and records each step. */
export function simulateInserts(params: SimulationParams): {
  readonly frames: InsertFrame[];
  readonly tree: BPlusTree<number>;
} {
  const tree = new BPlusTree<number>({
    maxKeys: params.maxKeysPerPage,
    fillfactor: params.fillfactor,
  });
  const frames = insertIds(params).map((id) => {
    const result = tree.insert([id], id);
    const leaves: LeafPage<number>[] = tree.leaves();
    const keys = leaves.reduce((sum, leaf) => sum + leaf.keys.length, 0);
    return {
      id,
      pagesWritten: result.pagesWritten.length,
      splits: result.splits,
      height: tree.height,
      leaves: leaves.length,
      leafFill: keys / (leaves.length * params.maxKeysPerPage),
    };
  });
  return { frames, tree };
}

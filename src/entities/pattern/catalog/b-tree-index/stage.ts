import {
  buildModel,
  DEFAULT_PARAMS,
  runQuery,
  THUMBNAIL,
  treeLevels,
  type Database,
  type InsertOrder,
  type PageView,
  type Query,
  type QueryRun,
  type SimulationParams,
  type Structure,
} from "@/entities/pattern/catalog/b-tree-index/simulation";

/** Helpers shared by the detail simulation and the card thumbnail. */

/* ---------- Controls ---------- */

export type Operation = "select" | "insert";

export const DATABASES: readonly Database[] = ["postgresql", "mysql"];
export const STAGE_QUERIES: readonly Query[] = [
  "customer",
  "customer-range",
  "customer-latest",
  "customer-covering",
  "created-only",
  "no-index",
];

export interface StageParams {
  readonly db: Database;
  readonly operation: Operation;
  readonly query: Query;
  readonly order: InsertOrder;
}

export const DEFAULT_STAGE: StageParams = {
  db: DEFAULT_PARAMS.db,
  operation: "select",
  query: DEFAULT_PARAMS.query,
  order: DEFAULT_PARAMS.insertOrder,
};

/**
 * Keys inserted in the INSERT view: 30, where sequential and random order end with different
 * leaf counts at 4 keys per page (with the 24 of the SELECT view both end at 8 leaves).
 */
export const INSERT_ROWS = { customers: 6, ordersPerCustomer: 5 } as const;

/** The model's parameters for a stage setting; the default SELECT is the model's DEFAULT_PARAMS. */
export function simParams(stage: StageParams): SimulationParams {
  return {
    ...DEFAULT_PARAMS,
    db: stage.db,
    query: stage.query,
    insertOrder: stage.order,
    ...(stage.operation === "insert" ? INSERT_ROWS : {}),
  };
}

/** A full scan: no index can narrow the search, so every table page is read. */
export const isFullScan = (query: Query) => query === "created-only" || query === "no-index";

/* ---------- SELECT: the pages a query reads ---------- */

/** One PostgreSQL heap page and the order ids on it. */
export interface HeapPage {
  readonly id: number;
  readonly rows: readonly number[];
}

/** One page read, in order. `lookup` is the row an InnoDB primary key descent looks up. */
export interface ReadStep {
  /** Badge number, from 1. */
  readonly n: number;
  readonly structure: Structure;
  readonly pageId: number;
  readonly level: number | null;
  readonly lookup: number | null;
  /** Index of the step's segment (consecutive reads of one structure, or one lookup). */
  readonly segment: number;
}

export interface Segment {
  readonly structure: Structure;
  readonly lookup: number | null;
  readonly first: number;
  readonly last: number;
}

export interface SelectRun {
  readonly params: SimulationParams;
  readonly run: QueryRun;
  readonly index: readonly PageView[][];
  readonly primary: readonly PageView[][];
  readonly heap: readonly HeapPage[];
  readonly steps: readonly ReadStep[];
  readonly segments: readonly Segment[];
  readonly fullScan: boolean;
  /** Orders in the table. */
  readonly rows: number;
}

export function selectRun(params: SimulationParams): SelectRun {
  const model = buildModel(params);
  const run = runQuery(params, model);
  const fullScan = isFullScan(params.query);
  const height = model.primary.height;
  const heap: HeapPage[] = [];
  for (const order of model.orders) {
    const id = Math.floor((order.id - 1) / params.rowsPerTablePage);
    const page = heap[id] ?? { id, rows: [] };
    heap[id] = { id, rows: [...page.rows, order.id] };
  }
  // InnoDB fetches each match with its own primary key descent, in the order of `run.rows`.
  const firstPrimary = run.reads.findIndex((read) => read.structure === "primary");
  const lookupOf = (at: number): number | null => {
    const read = run.reads[at];
    if (fullScan || read?.structure !== "primary" || firstPrimary < 0) return null;
    return run.rows[Math.floor((at - firstPrimary) / height)] ?? null;
  };
  const segments: Segment[] = [];
  const steps = run.reads.map((read, at): ReadStep => {
    const lookup = lookupOf(at);
    const last = segments.at(-1);
    if (!last || last.structure !== read.structure || last.lookup !== lookup) {
      segments.push({ structure: read.structure, lookup, first: at + 1, last: at + 1 });
    } else {
      segments[segments.length - 1] = { ...last, last: at + 1 };
    }
    return { n: at + 1, ...read, lookup, segment: segments.length - 1 };
  });
  return {
    params,
    run,
    index: treeLevels(model.index),
    primary: treeLevels(model.primary),
    heap,
    steps,
    segments,
    fullScan,
    rows: model.orders.length,
  };
}

/** A key or row cell: returned by the query, read and thrown away by a filter, or untouched. */
export type CellState = "match" | "filtered" | "none";

export interface SelectState {
  readonly cursor: number;
  readonly current: ReadStep | null;
  /** Reads so far per page, keyed `${structure}:${pageId}`. */
  readonly reads: Readonly<Record<string, number>>;
  /** Cell states keyed `${structure}:${pageId}:${key}`; missing means "none". */
  readonly cells: Readonly<Record<string, CellState>>;
  /** Index pages read so far (the secondary index). */
  readonly indexPages: number;
  /** Table pages read so far: heap pages (PostgreSQL) or primary key pages (InnoDB). */
  readonly tablePages: number;
  readonly examined: number;
  readonly returned: number;
}

export const pageKey = (structure: Structure, pageId: number) => `${structure}:${pageId}`;
export const cellKey = (structure: Structure, pageId: number, key: string) =>
  `${structure}:${pageId}:${key}`;

/** The id an index or primary key entry points to: the last column of its key text. */
export const entryId = (key: string) => Number(key.split(":").at(-1));

function leafKeys(levels: readonly PageView[][], pageId: number): readonly string[] {
  return levels.at(-1)?.find((page) => page.id === pageId)?.keys ?? [];
}

/** What the reader sees after `cursor` reads (0 = before the first). */
export function selectState(sel: SelectRun, cursor: number): SelectState {
  const done = sel.steps.slice(0, Math.max(0, Math.min(cursor, sel.steps.length)));
  const matches = new Set(sel.run.rows);
  const reads: Record<string, number> = {};
  const cells: Record<string, CellState> = {};
  let indexPages = 0;
  let tablePages = 0;
  for (const step of done) {
    const page = pageKey(step.structure, step.pageId);
    reads[page] = (reads[page] ?? 0) + 1;
    if (step.structure === "index") indexPages += 1;
    else tablePages += 1;
    const leaf = step.level === null || step.level === sel.index.length - 1;
    if (step.structure === "index" && leaf) {
      for (const key of leafKeys(sel.index, step.pageId)) {
        if (matches.has(entryId(key))) cells[cellKey("index", step.pageId, key)] = "match";
      }
    }
    if (step.structure === "table") {
      const rows = sel.heap[step.pageId]?.rows ?? [];
      for (const id of rows) {
        const state: CellState = matches.has(id) ? "match" : sel.fullScan ? "filtered" : "none";
        if (state !== "none") cells[cellKey("table", step.pageId, String(id))] = state;
      }
    }
    if (step.structure === "primary" && step.level === sel.primary.length - 1) {
      for (const key of leafKeys(sel.primary, step.pageId)) {
        const id = entryId(key);
        const state: CellState = sel.fullScan
          ? matches.has(id)
            ? "match"
            : "filtered"
          : id === step.lookup
            ? "match"
            : "none";
        if (state !== "none") cells[cellKey("primary", step.pageId, key)] = state;
      }
    }
  }
  const tableCells = Object.entries(cells).filter(([key]) => !key.startsWith("index:"));
  const covering = sel.params.query === "customer-covering";
  const examined = covering
    ? Object.keys(cells).length
    : tableCells.filter(([, state]) => state !== "none").length;
  const returned = covering
    ? Object.keys(cells).length
    : tableCells.filter(([, state]) => state === "match").length;
  return {
    cursor: done.length,
    current: done.at(-1) ?? null,
    reads,
    cells,
    indexPages,
    tablePages,
    examined,
    returned,
  };
}

/* ---------- Thumbnail ---------- */

/**
 * The card loop: the thumbnail scenario's reads (index, then heap), a hold, the same query
 * without the index reading every heap page, and a hold.
 */
export const THUMB = {
  indexed: selectRun(THUMBNAIL),
  scan: selectRun({ ...THUMBNAIL, query: "no-index" }),
  readMs: 600,
  holdMs: 2200,
} as const;

const phaseMs = (sel: SelectRun) => sel.steps.length * THUMB.readMs + THUMB.holdMs;

export const THUMB_PERIOD_MS = phaseMs(THUMB.indexed) + phaseMs(THUMB.scan);

/** The run and read count the card shows at `timeMs` into its loop. */
export function thumbAt(timeMs: number): { readonly sel: SelectRun; readonly cursor: number } {
  const time = ((timeMs % THUMB_PERIOD_MS) + THUMB_PERIOD_MS) % THUMB_PERIOD_MS;
  const first = phaseMs(THUMB.indexed);
  const sel = time < first ? THUMB.indexed : THUMB.scan;
  const local = time < first ? time : time - first;
  return { sel, cursor: Math.min(sel.steps.length, Math.floor(local / THUMB.readMs) + 1) };
}

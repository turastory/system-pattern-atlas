import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildModel,
  DEFAULT_PARAMS,
  QUERIES,
  runQuery,
  simulateInserts,
  THUMBNAIL,
  treeLevels,
  type SimulationParams,
} from "@/entities/pattern/catalog/b-tree-index/simulation";
import { measured, VERIFIED } from "@/entities/pattern/catalog/b-tree-index/verifiedRuns";

const RESULTS = resolve(process.cwd(), "../research/verify/b-tree-index/results.tsv");

/** results.tsv read on its own, without the generator, so the two can't share a parsing bug. */
function readResults() {
  const [header = [], ...lines] = readFileSync(RESULTS, "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("\t"));
  return lines.map((cells) =>
    Object.fromEntries(header.map((name, index) => [name, cells[index] ?? ""])),
  );
}

const num = (text: string, pattern: RegExp) => Number(pattern.exec(text)?.[1] ?? Number.NaN);
const reads = (params: SimulationParams) =>
  runQuery(params)
    .reads.map((read) => `${read.structure[0]}${read.pageId}`)
    .join(" ");

describe("verifiedRuns.ts matches results.tsv", () => {
  it("has every recorded step with its value", () => {
    const rows = readResults();
    expect(VERIFIED.runs.flatMap((run) => run.steps)).toHaveLength(rows.length);
    for (const row of rows) {
      const run = VERIFIED.runs.find(
        (candidate) => `${candidate.db}/${candidate.scenario}` === row.run_id,
      );
      const step = run?.steps.find((candidate) => candidate.step === Number(row.step));
      expect(step, `${row.run_id} ${row.step}`).toEqual({
        step: Number(row.step),
        session: row.session,
        key: row.key,
        statement: row.statement,
        value: row.value,
      });
    }
  });
});

describe("thumbnail scenario", () => {
  it("descends three index levels and fetches two table pages", () => {
    const run = runQuery(THUMBNAIL);
    expect(reads(THUMBNAIL)).toBe("i8 i2 i3 t3 t4");
    expect(run).toMatchObject({ rows: [14, 20], indexPages: 3, tablePages: 2 });
  });

  it("reads every table page without the index", () => {
    expect(runQuery({ ...THUMBNAIL, query: "no-index" })).toMatchObject({
      rows: [2, 8, 14, 20],
      rowsExamined: 24,
      tablePages: 6,
    });
  });

  it("draws the index as a three-level tree with sorted leaves", () => {
    const levels = treeLevels(buildModel(THUMBNAIL).index);
    expect(levels.map((level) => level.length)).toEqual([1, 2, 7]);
    const leafKeys = (levels[2] ?? []).flatMap((page) => page.keys);
    expect(leafKeys).toHaveLength(24);
    expect(leafKeys[0]).toBe("1:6:6");
  });
});

describe("queries", () => {
  it("returns the same rows on both databases", () => {
    for (const query of QUERIES) {
      const pg = runQuery({ ...DEFAULT_PARAMS, query, db: "postgresql" });
      const my = runQuery({ ...DEFAULT_PARAMS, query, db: "mysql" });
      expect(my.rows, query).toEqual(pg.rows);
    }
  });

  it("looks each InnoDB match up again in the primary key, and covering reads skip it", () => {
    const my = runQuery({ ...DEFAULT_PARAMS, db: "mysql", query: "customer" });
    const primaryReads = my.reads.filter((read) => read.structure === "primary");
    expect(primaryReads).toHaveLength(4 * buildModel(DEFAULT_PARAMS).primary.height);
    const covering = runQuery({ ...DEFAULT_PARAMS, db: "mysql", query: "customer-covering" });
    expect(covering.reads.every((read) => read.structure === "index")).toBe(true);
  });

  it("returns the newest rows in order without a sort", () => {
    const run = runQuery({ ...DEFAULT_PARAMS, query: "customer-latest" });
    expect(run).toMatchObject({ rows: [20, 14], ordered: true });
  });

  it("can't descend by created_at alone and scans the whole table", () => {
    const run = runQuery({ ...DEFAULT_PARAMS, query: "created-only" });
    expect(run).toMatchObject({ rows: [9, 10, 11, 12], rowsExamined: 24, tablePages: 6 });
  });
});

describe("model against the measurements", () => {
  it("chose plans that match the model's page reads", () => {
    const pg = (key: string) => measured("postgresql", "reads", key);
    const my = (key: string) => measured("mysql", "reads", key);
    const tablePages = Number(pg("table-pages"));
    // No index, or created_at alone: the whole table.
    for (const key of ["no-index", "second-column"]) {
      expect(
        num(pg(key), /Seq Scan[^|]*\| [^|]*\| Rows Removed[^|]*\| Buffers: shared hit=(\d+)/),
      ).toBe(tablePages);
      expect(my(key)).toContain("Table scan on orders");
      expect(num(my(key), /Handler_read_rnd_next=(\d+)/)).toBe(1_000_001);
    }
    // customer_id = ?: one heap page per matching row (100 rows spread over the table).
    expect(num(pg("leftmost-eq"), /Heap Blocks: exact=(\d+)/)).toBe(100);
    expect(num(my("leftmost-eq"), /Handler_read_next=(\d+)/)).toBe(100);
    // ORDER BY created_at DESC LIMIT 10 reads the index backwards with no sort step.
    expect(pg("order-limit")).toContain("Index Scan Backward");
    expect(pg("order-limit")).not.toContain("Sort");
    expect(my("order-limit")).toContain("(reverse)");
    expect(num(my("order-limit"), /Handler_read_prev=(\d+)/)).toBe(9);
    // Covering reads never touch the table.
    expect(pg("covering")).toContain("Heap Fetches: 0");
    expect(my("covering")).toContain("Covering index lookup");
  });

  it("records the page reads the story and guide quote", () => {
    const pg = (key: string) => measured("postgresql", "reads", key);
    const buffers = (key: string) => num(pg(key), /Buffers: shared hit=(\d+)/);
    // customer_id = 4242 with no index: 13,334 pages read, 999,900 rows discarded.
    expect(Number(pg("table-pages"))).toBe(13_334);
    expect(buffers("no-index")).toBe(13_334);
    // A parallel scan reports rows removed per loop.
    const scan = pg("no-index");
    expect(num(scan, /Rows Removed by Filter: (\d+)/) * num(scan, /Seq Scan[^|]*loops=(\d+)/)).toBe(
      999_900,
    );
    // created_at range alone: a sequential scan over the same 13,334 pages.
    expect(pg("second-column")).toContain("Seq Scan");
    expect(buffers("second-column")).toBe(13_334);
    // With the index: 4 index pages and 100 heap pages.
    expect(
      num(pg("leftmost-eq"), /Bitmap Index Scan[^|]*\|[^|]*\| Buffers: shared read=(\d+)/),
    ).toBe(4);
    expect(num(pg("leftmost-eq"), /Heap Blocks: exact=(\d+)/)).toBe(100);
    // customer_id = 4242 AND created_at >= ...: 3 index pages, 57 rows.
    expect(
      num(pg("leftmost-range"), /Bitmap Index Scan[^|]*\|[^|]*\| Buffers: shared hit=(\d+)/),
    ).toBe(3);
    expect(num(pg("leftmost-range"), /actual rows=(\d+)/)).toBe(57);
    // Latest 10 orders: 13 pages backwards. Covering read: 5 pages, no heap fetch.
    expect(buffers("order-limit")).toBe(13);
    expect(buffers("covering")).toBe(5);
    expect(num(measured("mysql", "reads", "leftmost-eq"), /Handler_read_next=(\d+)/)).toBe(100);
  });

  it("packs sequential inserts to fillfactor and leaves gaps on random ones", () => {
    // The model counts page capacity in keys, not bytes. 407 is fitted backwards from the
    // measurement: at fillfactor 90 a leaf keeps 366 keys, about 1,000,000 / 2,733.
    const params = {
      ...DEFAULT_PARAMS,
      customers: 1_000,
      ordersPerCustomer: 200,
      maxKeysPerPage: 407,
    };
    const seq = simulateInserts({ ...params, insertOrder: "sequential" }).frames.at(-1);
    const rand = simulateInserts({ ...params, insertOrder: "random" }).frames.at(-1);
    const shape = (key: string) =>
      JSON.parse(measured("postgresql", "writes", key))[0] as {
        leaf_pages: string;
        avg_leaf_density: number;
      };
    const measuredSeq = shape("key-order-k_seq");
    const measuredRand = shape("key-order-k_rand");
    expect(seq?.leaves).toBe(Number(measuredSeq.leaf_pages));
    expect(seq?.leafFill).toBeCloseTo(measuredSeq.avg_leaf_density / 100, 1);
    expect(rand?.leaves).toBeGreaterThan(seq?.leaves ?? 0);
    expect(Math.abs((rand?.leaves ?? 0) / Number(measuredRand.leaf_pages) - 1)).toBeLessThan(0.1);
    const pk = JSON.parse(measured("postgresql", "reads", "pk-shape"))[0] as { leaf_pages: string };
    expect(Math.ceil(1_000_000 / Math.floor((407 * 90) / 100))).toBe(Number(pk.leaf_pages));
    // Two full runs of a million inserts take several seconds on a loaded or small CI machine.
  }, 60_000);

  it("measured more WAL and redo, and slower inserts, with three more indexes", () => {
    const pg = (key: string) => JSON.parse(measured("postgresql", "writes", key));
    const my = (key: string) => JSON.parse(measured("mysql", "writes", key));
    expect(pg("insert-w_pk3").walBytes).toBeGreaterThan(2 * pg("insert-w_pk").walBytes);
    expect(my("insert-w_pk3").redoBytes).toBeGreaterThan(1.5 * my("insert-w_pk").redoBytes);
    expect(pg("insert-w_pk3").ms).toBeGreaterThan(pg("insert-w_pk").ms);
    expect(my("insert-w_pk3").ms).toBeGreaterThan(my("insert-w_pk").ms);
  });
});

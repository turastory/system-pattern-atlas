import { describe, expect, it } from "vitest";

import { simulateInserts, THUMBNAIL } from "@/entities/pattern/catalog/b-tree-index/simulation";
import {
  DATABASES,
  DEFAULT_STAGE,
  insertRun,
  observedLeaves,
  observedReads,
  selectRun,
  selectState,
  simParams,
  splitsUpTo,
  STAGE_QUERIES,
  THUMB,
  THUMB_PERIOD_MS,
  thumbAt,
} from "@/entities/pattern/catalog/b-tree-index/stage";

describe("SELECT view", () => {
  it("ends with the model's counts for every query on both databases", () => {
    for (const db of DATABASES) {
      for (const query of STAGE_QUERIES) {
        const sel = selectRun(simParams({ ...DEFAULT_STAGE, db, query }));
        const end = selectState(sel, sel.steps.length);
        const label = `${db} ${query}`;
        expect(end.examined, label).toBe(sel.run.rowsExamined);
        expect(end.returned, label).toBe(sel.run.rows.length);
        expect(end.indexPages + end.tablePages, label).toBe(sel.run.reads.length);
        if (db === "postgresql") {
          expect(end.indexPages, label).toBe(sel.run.indexPages);
          expect(end.tablePages, label).toBe(sel.run.tablePages);
        }
      }
    }
  });

  it("starts with nothing read", () => {
    const sel = selectRun(simParams(DEFAULT_STAGE));
    expect(selectState(sel, 0)).toMatchObject({ cursor: 0, current: null, examined: 0 });
  });

  it("groups InnoDB reads into the index scan and one primary key lookup per row", () => {
    const sel = selectRun(simParams({ ...DEFAULT_STAGE, db: "mysql" }));
    expect(sel.segments.map((segment) => [segment.structure, segment.lookup])).toEqual([
      ["index", null],
      ["primary", 14],
      ["primary", 20],
    ]);
  });

  it("filters every row a full scan reads that does not match", () => {
    const sel = selectRun(simParams({ ...DEFAULT_STAGE, query: "created-only" }));
    const end = selectState(sel, sel.steps.length);
    const states = Object.values(end.cells);
    expect(states.filter((state) => state === "filtered")).toHaveLength(20);
    expect(states.filter((state) => state === "match")).toHaveLength(4);
  });
});

describe("INSERT view", () => {
  it("replays simulateInserts one key at a time", () => {
    for (const order of ["sequential", "random"] as const) {
      const params = simParams({ ...DEFAULT_STAGE, operation: "insert", order });
      const run = insertRun(params);
      const frames = simulateInserts(params).frames;
      expect(run.steps.map((step) => step.frame)).toEqual(frames);
      expect(run.steps.map((step) => step.levels.at(-1)?.length)).toEqual(
        frames.map((frame) => frame.leaves),
      );
    }
  });

  it("ends with more leaves in random order than in key order", () => {
    const end = (order: "sequential" | "random") => {
      const run = insertRun(simParams({ ...DEFAULT_STAGE, operation: "insert", order }));
      return { leaves: run.steps.at(-1)?.frame.leaves, splits: splitsUpTo(run, run.steps.length) };
    };
    expect(end("sequential")).toEqual({ leaves: 10, splits: 11 });
    expect(end("random").leaves).toBe(12);
  });
});

describe("recorded runs", () => {
  it("reads the recorded page and row counts", () => {
    expect(observedReads("postgresql").map((bar) => bar.value)).toEqual([
      104, 60, 13, 5, 13_334, 13_334,
    ]);
    expect(observedReads("mysql").map((bar) => bar.value)).toEqual([
      100, 57, 9, 100, 1_000_001, 1_000_001,
    ]);
  });

  it("reads the recorded leaf counts for both insert orders", () => {
    expect(observedLeaves("postgresql")).toEqual([
      { key: "sequential", leaves: 547, density: 90 },
      { key: "random", leaves: 651, density: 75.67 },
    ]);
    expect(observedLeaves("mysql").map((bar) => bar.leaves)).toEqual([1191, 1692]);
  });
});

describe("thumbnail", () => {
  it("replays the thumbnail scenario, then the same query without the index", () => {
    expect(THUMB.indexed.params).toEqual(THUMBNAIL);
    const first = thumbAt(0);
    expect(first.sel).toBe(THUMB.indexed);
    const indexedEnd = selectState(THUMB.indexed, THUMB.indexed.steps.length);
    expect([indexedEnd.indexPages, indexedEnd.tablePages]).toEqual([3, 2]);
    const last = thumbAt(THUMB_PERIOD_MS - 1);
    expect(last.sel).toBe(THUMB.scan);
    expect(selectState(last.sel, last.cursor)).toMatchObject({ tablePages: 6, examined: 24 });
  });
});

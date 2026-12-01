import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  INSERT_XID,
  simulate,
  THUMBNAIL,
  type SimulationParams,
} from "@/entities/pattern/catalog/mvcc/simulation";
import { measured, VERIFIED } from "@/entities/pattern/catalog/mvcc/verifiedRuns";

const RESULTS = resolve(process.cwd(), "../research/verify/mvcc/results.tsv");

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

const last = <T>(items: readonly T[]) => items[items.length - 1] as T;
const num = (text: string, pattern: RegExp) => Number(pattern.exec(text)?.[1] ?? Number.NaN);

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

describe("thumbnail scenario (PostgreSQL)", () => {
  const frames = simulate(THUMBNAIL);

  it("grows the table while L holds the horizon", () => {
    expect(frames.map((frame) => frame.pages)).toEqual([1, 2, 3, 4, 5, 5, 5]);
    expect(frames[2]?.vacuum).toEqual({ removed: 0, deadNotRemovable: 8 });
    expect(frames[3]?.horizon).toBe(INSERT_XID + 1);
    expect(frames.slice(1, 4).map((frame) => frame.longRead?.value)).toEqual([0, 0, 0]);
  });

  it("removes the dead versions once L commits but keeps the pages", () => {
    expect(frames[4]).toMatchObject({
      longOpen: false,
      vacuum: { removed: 16, deadNotRemovable: 0 },
      deadTuples: 0,
      pages: 5,
    });
    expect(frames[6]).toMatchObject({ vacuum: { removed: 4 + 4, deadNotRemovable: 0 }, pages: 5 });
  });

  it("makes every reader of the row step over the dead versions", () => {
    expect(frames[3]?.freshRead).toEqual({ value: 3, versionsRead: 4 });
    expect(frames[3]?.longRead).toEqual({ value: 0, versionsRead: 4 });
    expect(frames[4]?.freshRead).toEqual({ value: 4, versionsRead: 1 });
  });
});

describe("InnoDB", () => {
  const frames = simulate({ ...DEFAULT_PARAMS, db: "mysql" });

  it("keeps the table size and grows the history list instead", () => {
    expect(new Set(frames.map((frame) => frame.pages))).toEqual(new Set([1]));
    expect(frames.map((frame) => frame.historyListLength)).toEqual([0, 1, 2, 3, 0, 0, 0, 0, 0]);
    expect(frames[3]?.innodbRows[0]?.chain.map((version) => version.value)).toEqual([3, 2, 1, 0]);
  });

  it("makes only the old reader walk the undo log", () => {
    expect(frames[3]?.longRead).toEqual({ value: 0, versionsRead: 4 });
    expect(frames[3]?.freshRead).toEqual({ value: 3, versionsRead: 1 });
  });

  it("purges the undo records once the read view closes", () => {
    expect(frames[4]?.purged).toBe(4 * 4);
    expect(frames[4]?.innodbRows[0]?.chain).toHaveLength(1);
  });
});

describe("model against the postgres:17.12 measurements", () => {
  // 10,000 rows with a 100-byte filler: 173 pages at the start, so about 58 tuples per page.
  const table: SimulationParams = {
    ...DEFAULT_PARAMS,
    rows: 10_000,
    tuplesPerPage: 58,
    autovacuum_naptime: 1_000,
  };

  it("starts at the measured size", () => {
    const start = Number(measured("postgresql", "bloat", "pages-start"));
    expect(simulate({ ...table, ticks: 0 })[0]?.pages).toBe(start);
  });

  it("grows to the measured size and VACUUM removes nothing while the snapshot is open", () => {
    const frame = last(
      simulate({ ...table, longTransaction: { begin: 1, end: 99 }, vacuumTicks: [4], ticks: 4 }),
    );
    const report = measured("postgresql", "bloat", "vacuum-held");
    expect(frame.pages).toBe(Number(measured("postgresql", "bloat", "pages-updated")));
    expect(frame.vacuum).toEqual({
      removed: num(report, /tuples: (\d+) removed/),
      deadNotRemovable: num(report, /(\d+) are dead but not yet removable/),
    });
  });

  it("removes them after commit, keeps the size, and reuses the space", () => {
    const frames = simulate({
      ...table,
      longTransaction: { begin: 1, end: 4 },
      vacuumTicks: [4],
      ticks: 8,
    });
    const report = measured("postgresql", "bloat", "vacuum-after");
    expect(frames[4]?.vacuum?.removed).toBe(num(report, /tuples: (\d+) removed/));
    expect(frames[4]?.pages).toBe(Number(measured("postgresql", "bloat", "pages-after-vacuum")));
    expect(last(frames).pages).toBe(Number(measured("postgresql", "bloat", "pages-reused")));
  });

  it("matches the control run: VACUUM after every round, no open snapshot", () => {
    const frame = last(
      simulate({ ...table, longTransaction: null, vacuumTicks: [1, 2, 3, 4], ticks: 4 }),
    );
    expect(frame.pages).toBe(Number(measured("postgresql", "bloat", "control-pages")));
  });

  it("makes old and new readers of a hot row pay the same, as EXPLAIN BUFFERS showed", () => {
    const buffers = (key: string) =>
      num(measured("postgresql", "hot-row", key), /Buffers: shared hit=(\d+)/);
    expect(buffers("plan-new-reader")).toBe(buffers("plan-old-reader"));
    expect(buffers("plan-new-reader")).toBeGreaterThan(10 * buffers("plan-after-vacuum"));
    const frame = last(
      simulate({ ...DEFAULT_PARAMS, rows: 1, longTransaction: { begin: 1, end: 999 }, ticks: 200 }),
    );
    expect(frame.longRead?.versionsRead).toBe(frame.freshRead.versionsRead);
  });
});

describe("model against the mysql:8.4.13 measurements", () => {
  it("adds about one history list entry per update transaction", () => {
    const updatesStep = VERIFIED.runs
      .find((run) => run.db === "mysql" && run.scenario === "hot-row")
      ?.steps.find((step) => step.key === "updates");
    const updates = num(updatesStep?.statement ?? "", /\((\d+) transactions\)/);
    const grown =
      Number(measured("mysql", "hot-row", "hll-held")) -
      Number(measured("mysql", "hot-row", "hll-start"));
    expect(Math.abs(grown - updates) / updates).toBeLessThan(0.01);
    // The model keeps every frame's undo chain, so its cost grows with the square of the ticks;
    // a few hundred update transactions show the one-entry-per-transaction rule.
    const ticks = 300;
    const frames = simulate({
      ...DEFAULT_PARAMS,
      db: "mysql",
      rows: 1,
      longTransaction: { begin: 1, end: ticks + 1 },
      ticks,
    });
    expect(frames.map((frame) => frame.historyListLength)).toEqual(
      Array.from({ length: ticks + 1 }, (_, tick) => tick),
    );
  });

  it("slows only the old reader, which rebuilds the old version from undo", () => {
    for (const scenario of ["history", "hot-row"]) {
      const oldReader = Number(measured("mysql", scenario, "time-old-reader"));
      const newReader = Number(measured("mysql", scenario, "time-new-reader"));
      expect(oldReader, scenario).toBeGreaterThan(2 * newReader);
    }
    const sizes = (key: string) => measured("mysql", "history", key);
    expect(sizes("sizes-held")).toBe(sizes("sizes-start"));
  });
});

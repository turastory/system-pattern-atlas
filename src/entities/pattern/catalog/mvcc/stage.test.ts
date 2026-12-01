import { describe, expect, it } from "vitest";

import { DEFAULT_PARAMS, simulate, THUMBNAIL } from "@/entities/pattern/catalog/mvcc/simulation";
import {
  DATABASES,
  DEFAULT_STAGE,
  innodbTableBytes,
  LONG_CHOICES,
  NAPTIMES,
  observedBars,
  simParams,
  snapshotSpan,
  stageRun,
  stateAt,
  THUMB,
  updateTransactions,
  type StageParams,
} from "@/entities/pattern/catalog/mvcc/stage";
import { measured } from "@/entities/pattern/catalog/mvcc/verifiedRuns";

const SETTINGS: StageParams[] = DATABASES.flatMap((db) =>
  LONG_CHOICES.flatMap((long) =>
    (db === "postgresql" ? NAPTIMES : [DEFAULT_STAGE.naptime]).map((naptime) => ({
      db,
      long,
      naptime,
    })),
  ),
);

const label = (stage: StageParams) => `${stage.db} ${stage.long} ${stage.naptime}`;

describe("mvcc stage replays the model", () => {
  it("uses the model's default parameters for the default setting", () => {
    expect(simParams(DEFAULT_STAGE)).toEqual(DEFAULT_PARAMS);
  });

  it("ends every tick's cleanup on the model's frame, with the model's reads", () => {
    for (const stage of SETTINGS) {
      const run = stageRun(simParams(stage));
      for (const frame of run.frames.slice(1)) {
        const last = run.events.findLast((event) => event.tick === frame.tick);
        const state = last?.state;
        expect(state?.pages, `${label(stage)} tick ${frame.tick}`).toBe(frame.pages);
        expect(state?.longRead, `${label(stage)} tick ${frame.tick}`).toEqual(frame.longRead);
        expect(state?.freshRead, `${label(stage)} tick ${frame.tick}`).toEqual(frame.freshRead);
        expect(state?.historyListLength).toBe(frame.historyListLength);
        if (stage.db === "postgresql") {
          expect(state?.slots.map((slot) => slot.version)).toEqual(frame.heap);
          expect(state?.dead).toBe(frame.deadTuples);
        } else {
          expect(
            state?.rows.map((row) => row.chain.map(({ trxId, value }) => ({ trxId, value }))),
          ).toEqual(frame.innodbRows.map((row) => row.chain));
        }
      }
    }
  });

  it("shows the dead versions a cleanup removes before it runs", () => {
    for (const stage of SETTINGS) {
      const run = stageRun(simParams(stage));
      run.events.forEach((event, index) => {
        if (event.kind !== "vacuum" && event.kind !== "purge") return;
        const before = stateAt(run, index);
        const removed = event.state.cleanup?.removed ?? 0;
        if (event.kind === "vacuum") {
          expect(before.dead - event.state.dead, `${label(stage)} ${event.n}`).toBe(removed);
          expect(before.slots.filter((slot) => slot.kind === "dead")).toHaveLength(removed);
        } else {
          const undo = (state: typeof before) =>
            state.rows.reduce((sum, row) => sum + row.chain.length - 1, 0);
          expect(undo(before) - undo(event.state), `${label(stage)} ${event.n}`).toBe(removed);
        }
      });
    }
  });

  it("numbers badges in time order", () => {
    for (const stage of SETTINGS) {
      const { events } = stageRun(simParams(stage));
      events.forEach((event, index) => {
        expect(event.n).toBe(index + 1);
        if (index > 0) expect(event.at, label(stage)).toBeGreaterThan(events[index - 1]?.at ?? 0);
      });
    }
  });
});

describe("mvcc stage, default setting", () => {
  it("PostgreSQL: autovacuum keeps the dead versions while L is open, the pages stay after COMMIT", () => {
    const run = stageRun(simParams(DEFAULT_STAGE));
    const kinds = run.events.map((event) => `${event.kind}${event.tick}`);
    expect(kinds.slice(0, 9)).toEqual([
      "begin1",
      "update1",
      "update2",
      "vacuum2",
      "update3",
      "update4",
      "commit4",
      "vacuum4",
      "update5",
    ]);
    expect(run.events[3]?.state).toMatchObject({
      cleanup: { tick: 2, removed: 0, held: 8 },
      held: 8,
      pages: 3,
    });
    // L reads the first value while the readers of the row step over every version.
    expect(run.events[5]?.state.longRead).toEqual({ value: 0, versionsRead: 5 });
    expect(run.events[5]?.state.slots.find((slot) => slot.longReads)?.version).toMatchObject({
      row: 0,
      value: 0,
    });
    // COMMIT turns the kept versions removable; autovacuum then removes all of them.
    expect(run.events[6]?.state).toMatchObject({ dead: 16, held: 0, pages: 5 });
    expect(run.events[7]?.state).toMatchObject({ dead: 0, pages: 5, cleanup: { removed: 16 } });
    expect(stateAt(run, run.events.length).pages).toBe(5);
    const span = snapshotSpan(run, 7);
    expect(span?.from).toBeCloseTo(0.68);
    expect(span?.to).toBeCloseTo(4.18);
  });

  it("InnoDB: the table keeps one page and purge waits for the read view", () => {
    const run = stageRun(simParams({ ...DEFAULT_STAGE, db: "mysql" }));
    const commit = run.events.findIndex((event) => event.kind === "commit");
    expect(run.events.slice(0, commit + 2).map((event) => event.state.historyListLength)).toEqual([
      0, 1, 2, 3, 4, 4, 0,
    ]);
    const held = run.events[commit]?.state;
    expect(held?.rows[0]?.chain.map((version) => version.kind)).toEqual([
      "live",
      "dead",
      "dead",
      "dead",
      "dead",
    ]);
    expect(run.events[commit - 1]?.state.rows[0]?.chain.at(-1)).toMatchObject({
      kind: "held",
      longReads: true,
      value: 0,
    });
    expect(new Set(run.events.map((event) => event.state.pages))).toEqual(new Set([1]));
  });

  it("the thumbnail replays the thumbnail scenario", () => {
    const frames = simulate(THUMBNAIL);
    expect(stateAt(THUMB.run, THUMB.run.events.length).pages).toBe(frames.at(-1)?.pages);
    expect(THUMB.run.events.map((event) => event.state.pages)).toEqual([
      1, 2, 3, 3, 4, 5, 5, 5, 5, 5, 5,
    ]);
  });
});

describe("observed strip matches the recorded runs", () => {
  it("PostgreSQL: pages and VACUUM VERBOSE counts from the bloat run", () => {
    expect(observedBars("postgresql")).toEqual([
      { key: "start", value: 173 },
      { key: "held", value: 863, vacuum: { removed: 0, held: 40000 } },
      { key: "after", value: 863, vacuum: { removed: 40000, held: 0 } },
      { key: "reused", value: 863 },
      { key: "full", value: 173 },
      { key: "control", value: 345 },
    ]);
    expect(measured("postgresql", "bloat", "vacuum-held")).toContain(
      "0 removed, 50000 remain, 40000 are dead but not yet removable",
    );
  });

  it("InnoDB: history list length from both runs, table file unchanged", () => {
    expect(observedBars("mysql").map((bar) => [bar.key, bar.value])).toEqual([
      ["start", 24],
      ["held", 10003],
      ["after1", 1604],
      ["after10", 1605],
      ["otherHeld", 22],
      ["otherAfter10", 23],
    ]);
    expect(updateTransactions("hot-row")).toBe(10000);
    expect(updateTransactions("history")).toBe(4);
    expect(innodbTableBytes()).toEqual({ start: 9437184, held: 9437184 });
  });
});

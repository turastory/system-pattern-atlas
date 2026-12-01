import { describe, expect, it } from "vitest";

import {
  duplicateRooms,
  outcomeOf,
  RECORDED,
  runFor,
  type Params,
} from "@/entities/pattern/catalog/gap-lock/simulation";
import {
  endKind,
  indexRowsAt,
  liveOutcome,
  stepArgument,
  waitSpans,
} from "@/entities/pattern/catalog/gap-lock/stage";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";

const mysqlRR = (scenario: Params["scenario"]) =>
  runFor(VERIFIED, { db: "mysql", transaction_isolation: "REPEATABLE-READ", scenario });

const room = (scenario: Params["scenario"], cursor: number) => {
  const row = indexRowsAt(mysqlRR(scenario), cursor)[0];
  if (!row) throw new Error("missing idx_room");
  return row;
};

describe("gap lock stage", () => {
  it("ends every recorded run with the outcome and the committed rooms it recorded", () => {
    for (const params of RECORDED) {
      const run = runFor(VERIFIED, params);
      const label = JSON.stringify(params);
      const end = liveOutcome(run, run.steps.length);
      const dups = duplicateRooms(run);
      expect(end.kind, label).toBe(dups.length > 0 ? "duplicate" : outcomeOf(run));
      expect(endKind(run), label).toBe(end.kind);
      if (end.kind === "duplicate") expect([end.room], label).toEqual(dups);
      const idx = indexRowsAt(run, run.steps.length)[0];
      expect(
        idx?.entries.map((entry) => entry.key),
        label,
      ).toEqual((run.final?.state ?? []).map((row) => row.value).sort((a, b) => a - b));
      expect(
        idx?.entries.some((entry) => entry.writer !== null),
        label,
      ).toBe(false);
      expect(idx?.locks, label).toEqual([]);
    }
  });

  it("missing key: X,GAP sits on the gap before 30, and room 25 waits as a ghost there", () => {
    const at3 = room("missing-key", 3);
    expect(at3.entries.map((entry) => entry.key)).toEqual([10, 20, 30]);
    expect(at3.locks).toEqual([
      expect.objectContaining({ session: "T1", mode: "X,GAP", gapBefore: 2, record: null }),
    ]);
    // 15 and 35 are in, uncommitted; 25 waits on an insert-intention lock in the locked gap.
    const at6 = room("missing-key", 6);
    expect(at6.entries.map((entry) => [entry.key, entry.writer])).toEqual([
      [10, null],
      [15, "T2"],
      [20, null],
      [30, null],
      [35, "T2"],
    ]);
    expect(at6.locks).toContainEqual(
      expect.objectContaining({
        session: "T2",
        mode: "X,GAP,INSERT_INTENTION",
        waiting: true,
        insertKey: 25,
        gapBefore: 3,
      }),
    );
    expect(liveOutcome(mysqlRR("missing-key"), 6)).toEqual({
      kind: "blocked",
      done: false,
      rooms: [25],
      holder: "T1",
    });
    // After T1 commits the insert intention is granted on the entry T2 put in.
    const at7 = room("missing-key", 7);
    const granted = at7.locks.find((lock) => lock.insertIntention);
    expect(granted).toMatchObject({ waiting: false, insertKey: null });
    expect(at7.entries[granted?.insertEntry ?? -1]?.key).toBe(25);
    expect(waitSpans(mysqlRR("missing-key"), 6, 0.5)).toEqual([
      { session: "T2", from: 6, to: 6.5, open: true },
    ]);
  });

  it("check-then-insert at REPEATABLE READ: both hold X,GAP, then T2 gets 1213", () => {
    const at4 = room("check-then-insert", 4);
    expect(at4.locks.map((lock) => [lock.session, lock.mode, lock.gapBefore])).toEqual([
      ["T1", "X,GAP", 2],
      ["T2", "X,GAP", 2],
    ]);
    expect(liveOutcome(mysqlRR("check-then-insert"), 5)).toMatchObject({ kind: "blocked" });
    const outcome = liveOutcome(mysqlRR("check-then-insert"), 6);
    expect(outcome).toMatchObject({ kind: "deadlock", step: { session: "T2", errorCode: "1213" } });
    // T1's insert is in; its new entry 25 splits the gap, so the locks now sit on (20, 25) and (25, 30).
    const at6 = room("check-then-insert", 6);
    expect(at6.entries.map((entry) => entry.key)).toEqual([10, 20, 25, 30]);
    expect(at6.locks.filter((lock) => !lock.insertIntention).map((lock) => lock.gapBefore)).toEqual(
      [2, 3],
    );
  });

  it("without gap locks the check-then-insert commits room 25 twice", () => {
    for (const params of [
      { db: "mysql", transaction_isolation: "READ-COMMITTED" },
      { db: "postgresql", transaction_isolation: "READ-COMMITTED" },
      { db: "postgresql", transaction_isolation: "REPEATABLE-READ" },
    ] as const) {
      const run = runFor(VERIFIED, { ...params, scenario: "check-then-insert" });
      expect(liveOutcome(run, 6).kind).toBe("running");
      expect(liveOutcome(run, 8)).toEqual({ kind: "duplicate", room: 25 });
      const twice = indexRowsAt(run, 8)[0]?.entries.filter((entry) => entry.duplicate);
      expect(twice?.map((entry) => entry.id)).toEqual([4, 5]);
    }
  });

  it("draws PRIMARY only for the runs that lock it, with next-key X on every record (no index)", () => {
    expect(indexRowsAt(mysqlRR("missing-key"), 0).map((row) => row.index)).toEqual(["idx_room"]);
    const noIndex = indexRowsAt(mysqlRR("no-index"), 4);
    expect(noIndex.map((row) => row.index)).toEqual(["idx_room", "PRIMARY"]);
    expect(noIndex[1]?.locks.map((lock) => [lock.mode, lock.record, lock.gapBefore])).toEqual([
      ["X", 0, 0],
      ["X", 1, 1],
      ["X", 2, 2],
      ["X", null, 3],
    ]);
    const pk = indexRowsAt(mysqlRR("pk-equal"), 4)[1];
    expect(pk?.locks.map((lock) => [lock.mode, lock.record, lock.gapBefore])).toEqual([
      ["X,REC_NOT_GAP", 1, null],
    ]);
    const waits = indexRowsAt(mysqlRR("no-index"), 6)[1]?.locks.filter((lock) => lock.waiting);
    expect(waits?.map((lock) => [lock.session, lock.insertKey])).toEqual([
      ["T2", 4],
      ["T3", 5],
    ]);
  });

  it("names each statement's argument", () => {
    const steps = mysqlRR("no-index").steps;
    expect(steps.map(stepArgument)).toEqual([
      null,
      null,
      null,
      "guest='b'",
      "15",
      "25",
      null,
      null,
      null,
    ]);
  });
});

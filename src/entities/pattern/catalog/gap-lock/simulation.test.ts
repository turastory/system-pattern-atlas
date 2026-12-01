import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { stepView } from "@/entities/pattern/catalog/gap-lock/replay";
import {
  duplicateRooms,
  gapTickAt,
  indexLock,
  outcomeOf,
  RECORDED,
  runFor,
  THUMBNAIL_KEY,
  THUMBNAIL_SCENARIO,
  thumbnailCursor,
  type Params,
} from "@/entities/pattern/catalog/gap-lock/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/gap-lock/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/gap-lock/results.tsv");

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

const pairs = (cell: string | undefined) =>
  cell
    ? cell.split(",").map((pair) => {
        const [id, value] = pair.split(":").map(Number);
        return { id, value };
      })
    : [];

const run = (params: Params) => runFor(VERIFIED, params);
const mysqlRR = (scenario: Params["scenario"]) =>
  run({ db: "mysql", transaction_isolation: "REPEATABLE-READ", scenario });
/** Locks after step `n` as "session mode data status" strings. */
const locksAfter = (params: Params, n: number) =>
  (run(params).steps[n - 1]?.locks ?? []).map(
    (lock) => `${lock.session} ${lock.index} ${lock.mode} ${lock.data} ${lock.status}`,
  );

describe("gap lock model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per listed parameter set", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(RECORDED.length);
    for (const params of RECORDED) expect(() => run(params)).not.toThrow();
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = VERIFIED.runs.find(
        (item) =>
          item.db === row.db && item.isolation === row.isolation && item.scenario === row.scenario,
      );
      if (!recorded) throw new Error(`missing ${row.run_id}`);
      expect(recorded.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({ note: row.message, state: pairs(row.state) });
        continue;
      }
      const isRead = row.action === "read" && row.result?.startsWith("ok");
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        rows: isRead ? (row.rows ? row.rows.split(",").map(Number) : []) : null,
        affected: row.affected ? Number(row.affected) : null,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step ? Number(row.finished_at_step) : null,
        elapsedMs: Number(row.elapsed_ms),
        locks: row.locks ? JSON.parse(row.locks) : null,
        state: pairs(row.state),
      });
    }
  });
});

describe("gap lock outcomes (pinned from the recorded runs)", () => {
  it("InnoDB REPEATABLE READ: FOR UPDATE on a missing key locks only the gap it falls in", () => {
    const recorded = mysqlRR("missing-key");
    expect(recorded.steps[2]).toMatchObject({ action: "read", rows: [] });
    expect(locksAfter(THUMBNAIL_KEY, 3)).toEqual(["T1 idx_room X,GAP 30, 3 GRANTED"]);
    // Rooms 15 and 35 fall in other gaps; room 25 waits until T1 commits at step 7.
    expect(recorded.steps.slice(3, 6).map((step) => step.finishedAtStep)).toEqual([null, null, 7]);
    expect(locksAfter(THUMBNAIL_KEY, 6)).toContain(
      "T2 idx_room X,GAP,INSERT_INTENTION 30, 3 WAITING",
    );
    expect(outcomeOf(recorded)).toBe("blocked");
  });

  it("two FOR UPDATEs on the same missing key both get the gap, and the INSERTs deadlock", () => {
    const recorded = mysqlRR("check-then-insert");
    expect(locksAfter({ ...THUMBNAIL_KEY, scenario: "check-then-insert" }, 4)).toEqual([
      "T1 idx_room X,GAP 30, 3 GRANTED",
      "T2 idx_room X,GAP 30, 3 GRANTED",
    ]);
    expect(recorded.steps[4]).toMatchObject({ session: "T1", finishedAtStep: 6 });
    expect(recorded.steps[5]).toMatchObject({
      session: "T2",
      result: "error",
      sqlstate: "40001",
      errorCode: "1213",
    });
    expect(outcomeOf(recorded)).toBe("deadlock");
    expect(duplicateRooms(recorded)).toEqual([]);
  });

  it("without gap locks (InnoDB READ COMMITTED, PostgreSQL) check-then-insert books room 25 twice", () => {
    const free: Params[] = [
      { db: "mysql", transaction_isolation: "READ-COMMITTED", scenario: "check-then-insert" },
      { db: "postgresql", transaction_isolation: "READ-COMMITTED", scenario: "check-then-insert" },
      { db: "postgresql", transaction_isolation: "REPEATABLE-READ", scenario: "check-then-insert" },
    ];
    for (const params of free) {
      expect(outcomeOf(run(params))).toBe("free");
      expect(duplicateRooms(run(params))).toEqual([25]);
    }
    for (const params of RECORDED.filter(
      (p) => p.db === "postgresql" || p.transaction_isolation === "READ-COMMITTED",
    )) {
      expect(outcomeOf(run(params)), JSON.stringify(params)).toBe("free");
    }
    expect(
      locksAfter(
        { db: "mysql", transaction_isolation: "READ-COMMITTED", scenario: "missing-key" },
        3,
      ),
    ).toEqual([]);
  });

  it("inserts into the same gap at different positions do not wait for each other", () => {
    expect(outcomeOf(mysqlRR("insert-intention"))).toBe("free");
  });

  it("the lock depends on the index: record only (PK), next-key plus gap (idx_room), everything (no index)", () => {
    const base = { db: "mysql", transaction_isolation: "REPEATABLE-READ" } as const;
    expect(locksAfter({ ...base, scenario: "pk-equal" }, 4)).toEqual([
      "T1 PRIMARY X,REC_NOT_GAP 2 GRANTED",
    ]);
    expect(outcomeOf(mysqlRR("pk-equal"))).toBe("free");

    expect(locksAfter({ ...base, scenario: "index-equal" }, 4)).toEqual([
      "T1 idx_room X 20, 2 GRANTED",
      "T1 idx_room X,GAP 30, 3 GRANTED",
      "T1 PRIMARY X,REC_NOT_GAP 2 GRANTED",
    ]);
    expect(locksAfter({ ...base, scenario: "no-index" }, 4)).toEqual([
      "T1 PRIMARY X 1 GRANTED",
      "T1 PRIMARY X 2 GRANTED",
      "T1 PRIMARY X 3 GRANTED",
      "T1 PRIMARY X supremum pseudo-record GRANTED",
    ]);
    for (const scenario of ["index-equal", "no-index"] as const) {
      const recorded = mysqlRR(scenario);
      expect(outcomeOf(recorded)).toBe("blocked");
      // Room 15 (T2) and room 25 (T3) both wait until T1 commits at step 7.
      expect(recorded.steps.slice(4, 6).map((step) => step.finishedAtStep)).toEqual([7, 7]);
    }
    // READ COMMITTED keeps only the matching row's record lock after the scan.
    expect(
      locksAfter({ db: "mysql", transaction_isolation: "READ-COMMITTED", scenario: "no-index" }, 4),
    ).toEqual(["T1 PRIMARY X,REC_NOT_GAP 2 GRANTED"]);
  });
});

describe("gap lock replay", () => {
  it("reads InnoDB lock modes into records and gaps", () => {
    const read = (mode: string, data: string) =>
      indexLock({ session: "T1", index: "idx_room", mode, status: "GRANTED", data });
    expect(read("X", "20, 2")).toMatchObject({ key: 20, id: 2, record: true, gap: true });
    expect(read("X,GAP", "30, 3")).toMatchObject({ key: 30, record: false, gap: true });
    expect(read("X,REC_NOT_GAP", "2")).toMatchObject({
      key: 2,
      id: null,
      record: true,
      gap: false,
    });
    expect(read("X", "supremum pseudo-record")).toMatchObject({
      key: "supremum",
      record: false,
      gap: true,
    });
    expect(read("X,GAP,INSERT_INTENTION", "30, 3")).toMatchObject({ insertIntention: true });
  });

  it("shows T2 waiting from step 6 until T1 commits at step 7", () => {
    const thumb = runFor(VERIFIED, THUMBNAIL_KEY);
    const insert = thumb.steps[5];
    if (!insert) throw new Error("missing step 6");
    expect(stepView(insert, 5, 6)).toEqual({ kind: "waiting" });
    expect(gapTickAt(thumb, 6)).toMatchObject({ sessions: { T1: "active", T2: "waiting" } });
    expect(gapTickAt(thumb, 6).indexLocks).toContainEqual(
      expect.objectContaining({ session: "T2", key: 30, insertIntention: true, waiting: true }),
    );
    expect(gapTickAt(thumb, 8)).toMatchObject({
      sessions: { T1: "committed", T2: "committed" },
      indexLocks: [],
    });
    expect(gapTickAt(thumb, 0)).toMatchObject({
      indexLocks: [],
      state: [{ id: 1 }, { id: 2 }, { id: 3 }],
    });
  });

  it("loops the missing-key run on the card", () => {
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stepMs * 6)).toBe(6);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.periodMs - 1)).toBe(8);
    expect(thumbnailCursor(THUMBNAIL_SCENARIO.stillAtMs)).toBe(6);
    expect(runFor(VERIFIED, THUMBNAIL_KEY).steps).toHaveLength(THUMBNAIL_SCENARIO.steps);
  });
});

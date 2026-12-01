import { describe, expect, it } from "vitest";

import {
  findRun,
  STEP_COUNT,
  type Database,
  type Fix,
  type Isolation,
} from "@/entities/pattern/catalog/lost-update/simulation";
import {
  activeHops,
  counterAt,
  liveOutcome,
  shownView,
  stepNote,
  waitSpans,
} from "@/entities/pattern/catalog/lost-update/stage";
import { VERIFIED } from "@/entities/pattern/catalog/lost-update/verifiedRuns";

const run = (db: Database, isolation: Isolation, fix: Fix) =>
  findRun(VERIFIED, { db, isolation, fix });

describe("lost update stage", () => {
  it("ends every run with the counter and increments it recorded, and nothing pending", () => {
    for (const recorded of VERIFIED.runs) {
      const label = `${recorded.db} ${recorded.isolation} ${recorded.fix}`;
      const end = counterAt(recorded, STEP_COUNT);
      expect(end.value, label).toBe(recorded.final?.counter);
      expect(end.increments, label).toBe(recorded.final?.increments);
      expect(end.lost, label).toBe(recorded.final?.invariant === "lost");
      expect(end.pending, label).toEqual([]);
    }
  });

  it("shows T1's write uncommitted, then both writes of 1 and a counter of 1 (InnoDB default)", () => {
    const lost = run("mysql", "REPEATABLE READ", "plain");
    expect(counterAt(lost, 5).pending).toEqual([{ session: "T1", value: 1 }]);
    expect(counterAt(lost, 6)).toMatchObject({ locked: true, value: 0 });
    expect(counterAt(lost, 7)).toMatchObject({ value: 1, pending: [{ session: "T2", value: 1 }] });
    expect(liveOutcome(lost, 7)).toEqual({ kind: "running" });
    expect(liveOutcome(lost, 8)).toEqual({ kind: "lost" });
  });

  it("names PostgreSQL REPEATABLE READ's rollback after the wait (40001)", () => {
    const pg = run("postgresql", "REPEATABLE READ", "plain");
    expect(liveOutcome(pg, 6)).toEqual({ kind: "waiting", session: "T2" });
    expect(liveOutcome(pg, 7)).toEqual({
      kind: "serialization",
      session: "T2",
      code: "40001",
      afterWait: true,
    });
  });

  it("keeps T2's later steps unsent while its FOR UPDATE waits", () => {
    const pg = run("postgresql", "REPEATABLE READ", "for-update");
    expect(shownView(pg, 5, 6)).toEqual({ kind: "pending" });
    expect(shownView(pg, 5, 7)).toEqual({ kind: "skipped" });
    expect(waitSpans(pg, 6, 0.5)).toEqual([{ session: "T2", from: 4, to: 6.5, open: true }]);
    expect(activeHops(pg, 6).map((hop) => [hop.index, hop.waiting])).toEqual([[3, true]]);
  });

  it("marks the version check's 0 rows as a conflict, and an InnoDB SERIALIZABLE deadlock as 1213", () => {
    const version = run("postgresql", "READ COMMITTED", "version");
    const write = version.steps[5];
    if (!write) throw new Error("missing step 6");
    expect(stepNote(write, shownView(version, 5, 7))).toEqual({ kind: "none" });
    expect(liveOutcome(version, STEP_COUNT)).toEqual({ kind: "conflict", session: "T2" });
    expect(liveOutcome(run("mysql", "SERIALIZABLE", "plain"), 6)).toMatchObject({
      kind: "deadlock",
      code: "1213",
    });
  });

  it("adds 1 to the committed value for an atomic UPDATE that waited", () => {
    const atomic = run("mysql", "READ COMMITTED", "atomic");
    expect(counterAt(atomic, 7).pending).toEqual([{ session: "T2", value: 2 }]);
  });
});

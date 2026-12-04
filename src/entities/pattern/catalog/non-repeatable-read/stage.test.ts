import { describe, expect, it } from "vitest";

import {
  findRun,
  outcomeOf,
  STEP_COUNT,
  type RunKey,
} from "@/entities/pattern/catalog/non-repeatable-read/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  stepStatement,
  waitSpans,
} from "@/entities/pattern/catalog/non-repeatable-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/non-repeatable-read/verifiedRuns";

const run = (key: Partial<RunKey>) =>
  findRun(VERIFIED, { db: "postgresql", isolation: "READ COMMITTED", mode: "update", ...key });

describe("non-repeatable read stage", () => {
  it("ends every run with the model's outcome", () => {
    for (const recorded of VERIFIED.runs)
      expect(liveOutcome(recorded, STEP_COUNT).kind, `${recorded.db} ${recorded.isolation}`).toBe(
        outcomeOf(recorded),
      );
  });

  it("turns T1's second read red once it differs from the first", () => {
    const recorded = run({});
    expect(liveOutcome(recorded, 5)).toEqual({ kind: "running" });
    expect(stepNote(recorded, 2, 3)).toEqual({ kind: "value", text: "100", tone: "on" });
    expect(stepNote(recorded, 5, 6)).toEqual({ kind: "value", text: "120", tone: "fail" });
    const outcome = liveOutcome(recorded, 6);
    expect(outcome).toMatchObject({
      kind: "non-repeatable",
      first: { value: "100" },
      second: { value: "120" },
    });
    expect(outcomeTone(outcome)).toBe("fail");
  });

  it("shows the DELETE as a missing row", () => {
    const recorded = run({ mode: "delete" });
    expect(stepNote(recorded, 3, 4)).toMatchObject({ kind: "write", text: "-1" });
    expect(stepNote(recorded, 5, 6)).toMatchObject({ text: "none", tone: "fail" });
  });

  it("draws one wait for T2's UPDATE and the COMMIT queued behind it", () => {
    const recorded = run({ db: "mysql", isolation: "SERIALIZABLE" });
    expect(liveOutcome(recorded, 4)).toEqual({ kind: "blocked", done: false });
    expect(waitSpans(recorded, 5, 0.5)).toEqual([{ session: "T2", from: 4, to: 5.5, open: true }]);
    expect(waitSpans(recorded, STEP_COUNT)).toEqual([
      { session: "T2", from: 4, to: 7, open: false },
    ]);
    expect(liveOutcome(recorded, STEP_COUNT)).toEqual({ kind: "blocked", done: true });
  });

  it("names the PostgreSQL 40001 on the FOR UPDATE and the locking clauses", () => {
    const recorded = run({ isolation: "REPEATABLE READ", mode: "plain-then-for-update" });
    expect(stepNote(recorded, 5, 6)).toEqual({ kind: "error", text: "40001", tone: "block" });
    expect(liveOutcome(recorded, STEP_COUNT)).toEqual({ kind: "aborted", code: "40001" });
    expect(stepStatement(recorded.steps[5]!)).toBe("SELECT … FOR UPDATE");
    expect(stepStatement(run({ mode: "for-share" }).steps[2]!)).toBe("SELECT … FOR SHARE");
  });

  it("reports the snapshot value against the committed one at PostgreSQL REPEATABLE READ", () => {
    expect(liveOutcome(run({ isolation: "REPEATABLE READ" }), 6)).toEqual({
      kind: "snapshot",
      value: "100",
      committed: "120",
    });
  });
});

import { describe, expect, it } from "vitest";

import { findRun, STEP_COUNT, type RunKey } from "@/entities/pattern/catalog/dirty-read/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  stepVerb,
  waitSpans,
} from "@/entities/pattern/catalog/dirty-read/stage";
import { VERIFIED } from "@/entities/pattern/catalog/dirty-read/verifiedRuns";

const run = (key: Partial<RunKey>) =>
  findRun(VERIFIED, { db: "mysql", isolation: "READ UNCOMMITTED", mode: "rollback", ...key });

describe("dirty read stage", () => {
  it("ends every run with the recorded outcome", () => {
    for (const recorded of VERIFIED.runs)
      expect(liveOutcome(recorded, STEP_COUNT).kind, `${recorded.db} ${recorded.isolation}`).toBe(
        recorded.final?.result,
      );
  });

  it("marks the dirty 0 red and keeps it as the outcome after the rollback", () => {
    const recorded = run({});
    expect(liveOutcome(recorded, 3)).toEqual({ kind: "running" });
    expect(stepNote(recorded, 3, 4)).toEqual({ kind: "value", text: "0", tone: "fail" });
    expect(stepNote(recorded, 5, 6)).toEqual({ kind: "value", text: "1", tone: "on" });
    const outcome = liveOutcome(recorded, STEP_COUNT);
    expect(outcome).toMatchObject({ kind: "dirty", committed: "1", read: { value: "0" } });
    expect(outcomeTone(outcome)).toBe("fail");
  });

  it("names T1's end by its statement", () => {
    expect(run({}).steps.map(stepVerb)).toEqual([
      "BEGIN",
      "BEGIN",
      "UPDATE",
      "SELECT",
      "ROLLBACK",
      "SELECT",
      "COMMIT",
    ]);
    expect(stepVerb(run({ mode: "commit" }).steps[4]!)).toBe("COMMIT");
  });

  it("draws the InnoDB SERIALIZABLE wait from step 4 to T1's ROLLBACK", () => {
    const recorded = run({ isolation: "SERIALIZABLE" });
    expect(liveOutcome(recorded, 4)).toEqual({ kind: "blocked", done: false });
    expect(stepNote(recorded, 3, 4)).toMatchObject({ kind: "wait", tone: "block" });
    expect(waitSpans(recorded, 4, 0.5)).toEqual([{ session: "T2", from: 4, to: 4.5, open: true }]);
    expect(waitSpans(recorded, STEP_COUNT)).toEqual([
      { session: "T2", from: 4, to: 5, open: false },
    ]);
    expect(liveOutcome(recorded, STEP_COUNT)).toEqual({ kind: "blocked", done: true });
  });

  it("reports committed-only reads at PostgreSQL READ UNCOMMITTED", () => {
    const outcome = liveOutcome(run({ db: "postgresql" }), 4);
    expect(outcome).toMatchObject({ kind: "committed-only", read: { value: "1", dirty: false } });
  });
});

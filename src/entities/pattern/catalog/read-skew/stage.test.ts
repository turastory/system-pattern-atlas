import { describe, expect, it } from "vitest";

import { runFor } from "@/entities/pattern/catalog/read-skew/simulation";
import { liveOutcome, stepNote } from "@/entities/pattern/catalog/read-skew/stage";
import { stepView } from "@/entities/pattern/catalog/isolation-levels/replay";

describe("read skew stage", () => {
  it("names what each step read or changed", () => {
    const run = runFor({
      db: "postgresql",
      transactionIsolation: "READ COMMITTED",
      scenario: "two-reads",
    });
    const notes = run.steps.map((step, index) => stepNote(step, stepView(step, index, 8)));
    expect(notes).toEqual([
      null,
      null,
      { kind: "read", account: "x", value: "50" },
      { kind: "write", account: "x", delta: -10 },
      { kind: "write", account: "y", delta: 10 },
      null,
      { kind: "read", account: "y", value: "60" },
      null,
    ]);
  });

  it("turns the sum red at 110 only once T1 has read both", () => {
    const run = runFor({
      db: "postgresql",
      transactionIsolation: "READ COMMITTED",
      scenario: "two-reads",
    });
    expect(liveOutcome(run, 6)).toEqual({ kind: "running" });
    expect(liveOutcome(run, 7)).toEqual({ kind: "skew", sum: 110 });
  });

  it("shows T2 waiting while T1 holds its shared locks, then a consistent sum", () => {
    const run = runFor({
      db: "postgresql",
      transactionIsolation: "READ COMMITTED",
      scenario: "lock-first",
    });
    expect(liveOutcome(run, 5)).toEqual({ kind: "waiting", session: "T2" });
    expect(liveOutcome(run, 8)).toEqual({ kind: "consistent", sum: 100 });
  });

  it("reports PostgreSQL's 40001 when T1's FOR SHARE is rejected", () => {
    const run = runFor({
      db: "postgresql",
      transactionIsolation: "REPEATABLE READ",
      scenario: "locking-read",
    });
    expect(liveOutcome(run, 8)).toEqual({ kind: "error", session: "T1", code: "40001" });
  });
});

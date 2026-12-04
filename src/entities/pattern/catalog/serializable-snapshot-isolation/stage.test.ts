import { describe, expect, it } from "vitest";

import { stepView } from "@/entities/pattern/catalog/isolation-levels/replay";
import { runFor } from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import {
  liveOutcome,
  outcomeTone,
  stepNote,
  stepVerb,
} from "@/entities/pattern/catalog/serializable-snapshot-isolation/stage";

describe("SSI stage", () => {
  it("names what each step read or changed", () => {
    const run = runFor({ transactionIsolation: "SERIALIZABLE", scenario: "write-skew" });
    const notes = run.steps.map((step, index) => stepNote(step, stepView(step, index, 8)));
    expect(notes).toEqual([
      null,
      null,
      { kind: "rows", count: "2" },
      { kind: "rows", count: "2" },
      { kind: "write", id: "Alice", value: "off" },
      { kind: "write", id: "Bob", value: "off" },
      null,
      { kind: "error", code: "40001" },
    ]);
    expect(run.steps.map(stepVerb)).toEqual([
      "BEGIN",
      "BEGIN",
      "SELECT",
      "SELECT",
      "UPDATE",
      "UPDATE",
      "COMMIT",
      "COMMIT",
    ]);
  });

  it("reports the write skew only once every step ran", () => {
    const run = runFor({ transactionIsolation: "REPEATABLE READ", scenario: "write-skew" });
    expect(liveOutcome(run, 7)).toEqual({ kind: "running" });
    expect(liveOutcome(run, 8)).toEqual({ kind: "anomaly" });
    expect(outcomeTone({ kind: "anomaly" })).toBe("fail");
  });

  it("reports the 40001, then the retry that committed", () => {
    const plain = runFor({ transactionIsolation: "SERIALIZABLE", scenario: "write-skew" });
    expect(liveOutcome(plain, 8)).toEqual({ kind: "error", session: "T2", code: "40001" });
    const retry = runFor({ transactionIsolation: "SERIALIZABLE", scenario: "write-skew-retry" });
    expect(liveOutcome(retry, 8)).toEqual({ kind: "error", session: "T2", code: "40001" });
    expect(liveOutcome(retry, retry.steps.length)).toEqual({
      kind: "retried",
      session: "T2",
      retry: "T2'",
    });
  });

  it("shows T3 waiting for a safe snapshot, then the wait as the outcome", () => {
    const run = runFor({ transactionIsolation: "SERIALIZABLE", scenario: "read-only-deferrable" });
    const set = run.steps.findIndex((step) => step.action === "set");
    const step = run.steps[set];
    if (!step) throw new Error("no SET step");
    expect(stepNote(step, stepView(step, set, set + 1))).toEqual({ kind: "deferrable" });
    expect(liveOutcome(run, 9)).toEqual({ kind: "waiting", session: "T3" });
    expect(liveOutcome(run, run.steps.length)).toEqual({ kind: "waited" });
  });

  it("ends the HOT run with both commits", () => {
    const run = runFor({ transactionIsolation: "SERIALIZABLE", scenario: "disjoint-index-hot" });
    expect(liveOutcome(run, run.steps.length)).toEqual({ kind: "committed" });
    expect(outcomeTone({ kind: "committed" })).toBe("on");
  });
});

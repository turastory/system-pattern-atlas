import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { firstError, outcomeOf } from "@/entities/pattern/catalog/isolation-levels/replay";
import {
  LEVELS,
  onCallAt,
  reportOf,
  rowsAt,
  runFor,
  SCENARIOS,
  THUMBNAIL,
  thumbnailCursor,
  type Level,
  type Scenario,
} from "@/entities/pattern/catalog/serializable-snapshot-isolation/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/serializable-snapshot-isolation/verifiedRuns";

// Vitest runs from site/; the recorded runs are copied next to it.
const RESULTS = resolve(
  process.cwd(),
  "evidence/verify/serializable-snapshot-isolation/results.tsv",
);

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

const run = (transactionIsolation: Level, scenario: Scenario) =>
  runFor({ transactionIsolation, scenario });

const READ_WRITE = "could not serialize access due to read/write dependencies among transactions";

describe("SSI model matches results.tsv", () => {
  const rows = readResults();

  it("has one recorded run per level and scenario", () => {
    expect(new Set(rows.map((row) => row.run_id)).size).toBe(VERIFIED.runs.length);
    expect(VERIFIED.runs).toHaveLength(LEVELS.length * SCENARIOS.length);
    expect(VERIFIED.date).toBe(rows[0]?.date);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = run(row.isolation as Level, row.scenario as Scenario);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toEqual({
          anomaly: row.result === "anomaly",
          state: row.value,
          detail: row.message,
        });
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        value: row.value,
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        finishedAtStep: row.finished_at_step === "" ? null : Number(row.finished_at_step),
      });
    }
  });
});

describe("SSI outcomes (pinned from the recorded runs)", () => {
  it("REPEATABLE READ lets both doctors go off call", () => {
    const recorded = run("REPEATABLE READ", "write-skew");
    expect(outcomeOf(recorded)).toBe("anomaly");
    expect(onCallAt(recorded, recorded.steps.length)).toBe(0);
  });

  it("SERIALIZABLE fails T2's COMMIT with 40001 and keeps one doctor on call", () => {
    const recorded = run("SERIALIZABLE", "write-skew");
    expect(firstError(recorded)).toMatchObject({
      step: 8,
      session: "T2",
      action: "commit",
      sqlstate: "40001",
      message: READ_WRITE,
    });
    expect(onCallAt(recorded, 8)).toBe(1);
    expect(recorded.steps.some((step) => step.finishedAtStep !== null)).toBe(false);
  });

  it("T2' reads one doctor on call after the retry and changes nothing", () => {
    const recorded = run("SERIALIZABLE", "write-skew-retry");
    const retried = recorded.steps.filter((step) => step.session === "T2'");
    expect(retried.map((step) => [step.action, step.result, step.value])).toEqual([
      ["begin", "ok", ""],
      ["read", "ok", "1"],
      ["write", "skipped", ""],
      ["commit", "ok", ""],
    ]);
    expect(recorded.final.state).toBe("on_call=1");
  });

  it("the read-only anomaly prints x=0,y=20 at REPEATABLE READ and T2's write fails at SERIALIZABLE", () => {
    const anomaly = run("REPEATABLE READ", "read-only-anomaly");
    expect(reportOf(anomaly, anomaly.steps.length)).toBe("x=0,y=20");
    expect(anomaly.final.state).toBe("x=-11,y=20");
    const serializable = run("SERIALIZABLE", "read-only-anomaly");
    expect(firstError(serializable)).toMatchObject({
      step: 10,
      session: "T2",
      action: "write",
      sqlstate: "40001",
      message: READ_WRITE,
    });
    expect(serializable.final.state).toBe("x=0,y=20");
  });

  it("READ ONLY DEFERRABLE waits for a safe snapshot and every transaction commits", () => {
    const recorded = run("SERIALIZABLE", "read-only-deferrable");
    expect(outcomeOf(recorded)).toBe("waited");
    expect(recorded.steps[8]).toMatchObject({
      session: "T3",
      result: "ok-after-wait",
      value: "x=-11,y=20",
      finishedAtStep: 11,
    });
    expect(firstError(recorded)).toBeNull();
  });

  it("disjoint shifts fail through a sequential scan or a non-HOT index update, and pass with HOT", () => {
    for (const scenario of ["disjoint-seqscan", "disjoint-index"] as const)
      expect(firstError(run("SERIALIZABLE", scenario)), scenario).toMatchObject({
        step: 8,
        session: "T2",
        sqlstate: "40001",
      });
    const hot = run("SERIALIZABLE", "disjoint-index-hot");
    expect(outcomeOf(hot)).toBe("hidden");
    expect(hot.final.state).toBe("Alice=off,Bob=on,Carol=on,Dave=off");
  });

  it("no REPEATABLE READ run fails", () => {
    for (const scenario of SCENARIOS)
      expect(firstError(run("REPEATABLE READ", scenario)), scenario).toBeNull();
  });
});

describe("SSI replay", () => {
  it("shows T2's change as pending and drops it after the 40001", () => {
    const recorded = run("SERIALIZABLE", "write-skew");
    expect(rowsAt(recorded, 7)).toEqual([
      { id: "Alice", committed: "off", pending: null },
      { id: "Bob", committed: "on", pending: { value: "off", session: "T2" } },
    ]);
    expect(rowsAt(recorded, 8)).toEqual([
      { id: "Alice", committed: "off", pending: null },
      { id: "Bob", committed: "on", pending: null },
    ]);
  });

  it("shows nothing for T3 until its read returns", () => {
    const recorded = run("SERIALIZABLE", "read-only-deferrable");
    expect(reportOf(recorded, 10)).toBeNull();
    expect(reportOf(recorded, 11)).toBe("x=-11,y=20");
  });

  it("loops the SERIALIZABLE write skew on the card and holds one doctor at the end", () => {
    const thumb = runFor(THUMBNAIL.params);
    expect(thumb.steps).toHaveLength(THUMBNAIL.stepCount);
    expect(onCallAt(thumb, thumbnailCursor(THUMBNAIL.stillAtMs))).toBe(1);
    expect(thumbnailCursor(0)).toBe(0);
    expect(thumbnailCursor(THUMBNAIL.periodMs - 1)).toBe(THUMBNAIL.stepCount);
  });
});

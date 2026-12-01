import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  arrivalsFor,
  committedVersion,
  conflictOf,
  DEFAULT_ISOLATION,
  DEFAULT_PARAMS,
  findRun,
  frameAt,
  losingWrite,
  simulate,
  stepView,
  sweep,
  THUMBNAIL_PARAMS,
  type Database,
  type Isolation,
  type RecordedScenario,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/optimistic-locking/verifiedRuns";

// Vitest runs from site/; the recorded runs live in the project's research folder.
const RESULTS = resolve(process.cwd(), "../research/verify/optimistic-locking/results.tsv");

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

const run = (
  db: Database,
  scenario: RecordedScenario,
  isolation: Isolation = DEFAULT_ISOLATION[db],
) => findRun(VERIFIED, { db, scenario, isolation });

describe("recorded runs match results.tsv", () => {
  const rows = readResults();

  it("has one run per database, isolation level and scenario", () => {
    expect(VERIFIED.runs).toHaveLength(new Set(rows.map((row) => row.run_id)).size);
    expect(VERIFIED.runs).toHaveLength(2 * 2 * 2);
  });

  it("replays every step and final state exactly as recorded", () => {
    for (const row of rows) {
      const recorded = findRun(VERIFIED, {
        db: row.db as Database,
        scenario: row.scenario as RecordedScenario,
        isolation: row.isolation as Isolation,
      });
      expect(recorded.image, row.run_id).toBe(row.image);
      if (row.step === "final") {
        expect(recorded.final, row.run_id).toBe(row.rows);
        continue;
      }
      expect(recorded.steps[Number(row.step) - 1], `${row.run_id} step ${row.step}`).toEqual({
        session: row.session,
        action: row.action,
        statement: row.statement,
        result: row.result,
        rows: row.rows,
        affected: row.affected === "" ? null : Number(row.affected),
        sqlstate: row.sqlstate,
        errorCode: row.error_code,
        message: row.message,
        issuedMs: Number(row.issued_ms),
        waitedMs: Number(row.waited_ms),
        finishedAtStep: row.finished_at_step === "" ? null : Number(row.finished_at_step),
      });
    }
  });
});

describe("version check outcomes (pinned from the recorded runs)", () => {
  it("a write after the other commit changes 0 rows, without an error", () => {
    for (const [db, isolation] of [
      ["postgresql", "READ COMMITTED"],
      ["mysql", "REPEATABLE READ"],
      ["mysql", "READ COMMITTED"],
    ] as const) {
      expect(conflictOf(run(db, "committed-first", isolation)), `${db} ${isolation}`).toEqual({
        kind: "zero-rows",
        waited: false,
      });
    }
  });

  it("a write during the other's uncommitted write waits for it, then changes 0 rows", () => {
    for (const [db, isolation] of [
      ["postgresql", "READ COMMITTED"],
      ["mysql", "REPEATABLE READ"],
      ["mysql", "READ COMMITTED"],
    ] as const) {
      const recorded = run(db, "in-flight", isolation);
      expect(conflictOf(recorded), `${db} ${isolation}`).toEqual({
        kind: "zero-rows",
        waited: true,
      });
      expect(losingWrite(recorded)).toMatchObject({ affected: 0, finishedAtStep: 7 });
      expect(losingWrite(recorded).waitedMs).toBeGreaterThanOrEqual(1000);
    }
  });

  it("PostgreSQL REPEATABLE READ answers the stale write with 40001 instead", () => {
    for (const scenario of ["committed-first", "in-flight"] as const) {
      const recorded = run("postgresql", scenario, "REPEATABLE READ");
      expect(conflictOf(recorded).kind).toBe("serialization-failure");
      expect(losingWrite(recorded)).toMatchObject({
        sqlstate: "40001",
        message: "could not serialize access due to concurrent update",
      });
    }
  });

  it("the retry reads version 2 and wins; both changes end up applied in order", () => {
    for (const recorded of VERIFIED.runs) {
      const retry = recorded.steps.find((step) => step.action === "retry-write");
      expect(retry, recorded.db).toMatchObject({ affected: 1 });
      expect(retry?.statement).toContain("AND version = 2");
      expect(recorded.final).toBe("body=B version=3");
    }
  });

  it("tracks the committed version while stepping", () => {
    const recorded = run("postgresql", "in-flight");
    expect(committedVersion(recorded, 5)).toBe(1);
    expect(stepView(recorded.steps[5]!, 5, 6)).toEqual({ kind: "waiting" });
    expect(committedVersion(recorded, 7)).toBe(2);
    expect(stepView(recorded.steps[5]!, 5, 7)).toEqual({ kind: "done" });
    expect(committedVersion(recorded, 12)).toBe(3);
  });
});

describe("contention model", () => {
  it("uses the same arrivals for both lanes", () => {
    const both = simulate(DEFAULT_PARAMS);
    expect(both.optimistic.arrivals).toEqual([1, 6, 69, 97]);
    expect(both.pessimistic.arrivals).toEqual(both.optimistic.arrivals);
    expect(arrivalsFor(DEFAULT_PARAMS)).toEqual([1, 6, 69, 97]);
  });

  it("pins the thumbnail run: 6 conflicts optimistic, a queue pessimistic", () => {
    const both = simulate(THUMBNAIL_PARAMS);
    expect(both.optimistic.summary).toEqual({
      commits: 4,
      conflicts: 6,
      retries: 6,
      gaveUp: 0,
      wastedMs: 1200,
      maxWaitMs: 0,
      meanLatencyMs: 567,
      makespanMs: 1058,
    });
    expect(both.pessimistic.summary).toEqual({
      commits: 4,
      conflicts: 0,
      retries: 0,
      gaveUp: 0,
      wastedMs: 0,
      maxWaitMs: 504,
      meanLatencyMs: 458,
      makespanMs: 800,
    });
    // Writer 0 wins first; writer 1's write at 206 finds version 2 instead of 1.
    expect(both.optimistic.events.slice(4, 7)).toEqual([
      { t: 201, writer: 0, kind: "commit", version: 2, attempt: 1 },
      { t: 206, writer: 1, kind: "conflict", version: 2, attempt: 1 },
      { t: 213, writer: 1, kind: "read", version: 2, attempt: 2 },
    ]);
  });

  it("shows the two lanes mid-run", () => {
    const both = simulate(THUMBNAIL_PARAMS);
    expect(frameAt(both.optimistic, 250)).toMatchObject({
      version: 2,
      commits: 1,
      conflicts: 1,
      holder: null,
    });
    expect(frameAt(both.optimistic, 250).writers.map((w) => w.phase)).toEqual([
      "done",
      "thinking",
      "thinking",
      "thinking",
    ]);
    expect(frameAt(both.pessimistic, 250).writers.map((w) => w.phase)).toEqual([
      "done",
      "holding",
      "waiting",
      "waiting",
    ]);
    expect(frameAt(both.pessimistic, 250).holder).toBe(1);
    expect(frameAt(both.optimistic, 2000).writers.every((w) => w.phase === "done")).toBe(true);
  });

  it("conflicts and give-ups grow with the number of writers; pessimistic waits grow instead", () => {
    const rows = sweep(DEFAULT_PARAMS, [1, 2, 4, 8, 16]);
    expect(rows.map((row) => row.optimistic.conflicts)).toEqual([0, 1, 6, 24, 62]);
    expect(rows.map((row) => row.optimistic.gaveUp)).toEqual([0, 0, 0, 2, 9]);
    expect(rows.map((row) => row.pessimistic.conflicts)).toEqual([0, 0, 0, 0, 0]);
    expect(rows.map((row) => row.pessimistic.maxWaitMs)).toEqual([0, 195, 504, 1304, 2904]);
  });

  it("has few conflicts when writes are spread out or short", () => {
    expect(
      simulate({ ...DEFAULT_PARAMS, writers: 8, arrivalSpreadMs: 5000 }).optimistic.summary
        .conflicts,
    ).toBe(0);
    expect(
      simulate({ ...DEFAULT_PARAMS, writers: 4, thinkMs: 20 }).optimistic.summary.conflicts,
    ).toBe(1);
  });

  it("keeps the invariants for many seeds", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const params = { ...DEFAULT_PARAMS, writers: 1 + (seed % 12), seed };
      const both = simulate(params);
      for (const lane of [both.optimistic, both.pessimistic]) {
        const { summary, events } = lane;
        expect(summary.commits + summary.gaveUp).toBe(params.writers);
        const commits = events.filter((event) => event.kind === "commit");
        // Every commit moves the version by exactly one: no write was lost.
        expect(commits.map((event) => event.version)).toEqual(commits.map((_, i) => i + 2));
      }
      expect(both.pessimistic.summary.gaveUp).toBe(0);
      expect(
        both.optimistic.events.every(
          (e) => e.kind !== "give-up" || e.attempt === params.maxAttempts,
        ),
      ).toBe(true);
    }
  });
});

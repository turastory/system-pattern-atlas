import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_PARAMS,
  findRun,
  losingWrite,
  simulate,
} from "@/entities/pattern/catalog/optimistic-locking/simulation";
import {
  axisEndMs,
  countsAt,
  etag,
  loopAt,
  progressAt,
  READ_SQL,
  rowAt,
  runEndMs,
  THUMBNAIL_SCENARIO,
  thumbnailNow,
  writeSql,
  zeroRowEngines,
} from "@/entities/pattern/catalog/optimistic-locking/stage";
import { VERIFIED } from "@/entities/pattern/catalog/optimistic-locking/verifiedRuns";

const SNIPPETS = resolve(process.cwd(), "src/snippets/optimistic-locking");

describe("optimistic locking stage matches the model", () => {
  it("ends every row as the model does, for every writer count", () => {
    for (const writers of [1, 2, 4, 8, 16]) {
      const run = simulate({ ...DEFAULT_PARAMS, writers }).optimistic;
      const end = runEndMs(run);
      expect(end, `${writers}`).toBeLessThan(axisEndMs(run));
      for (let writer = 0; writer < writers; writer += 1) {
        const row = rowAt(run, writer, end);
        const mine = run.events.filter((event) => event.writer === writer);
        const commit = mine.find((event) => event.kind === "commit");
        expect(row.end, `${writers}/${writer}`).toEqual(
          commit ? { kind: "commit", version: commit.version } : { kind: "gave-up" },
        );
        expect(row.spans).toHaveLength(run.segments.filter((s) => s.writer === writer).length);
        expect(row.marks.filter((mark) => mark.shape === "cut")).toHaveLength(
          mine.filter((event) => event.kind === "conflict").length,
        );
      }
      expect(countsAt(run, end)).toEqual({
        retries: run.summary.retries,
        conflicts: run.summary.conflicts,
      });
      expect(progressAt(run, end)).toEqual({
        commits: run.summary.commits,
        gaveUp: run.summary.gaveUp,
        backingOff: 0,
      });
    }
  });

  it("shows W2's lost check at 206 ms, its 7 ms backoff, then its read of version 2", () => {
    const run = simulate(DEFAULT_PARAMS).optimistic;
    expect(loopAt(run, 206)).toMatchObject({
      write: { writer: 1, expected: 1, ok: false, version: 2, gaveUp: false },
      backoff: { writer: 1, failures: 1, delayMs: 7 },
      current: 3,
    });
    expect(loopAt(run, 213)).toMatchObject({ read: { writer: 1, version: 2 }, current: 1 });
    expect(loopAt(run, 413).write).toMatchObject({ writer: 1, expected: 2, ok: true, version: 3 });
    const w2 = rowAt(run, 1, 250);
    expect(w2.spans).toEqual([
      { from: 6, to: 206, tone: "block" },
      { from: 206, to: 213, style: "dashed" },
      { from: 213, to: 250, tone: "on" },
    ]);
    expect(w2.marks).toEqual([{ at: 206, shape: "cut", tone: "block" }]);
    expect(rowAt(run, 0, 250).end).toEqual({ kind: "commit", version: 2 });
  });

  it("marks the writers that ran out of attempts in red", () => {
    const run = simulate({ ...DEFAULT_PARAMS, writers: 16 }).optimistic;
    const end = runEndMs(run);
    const gaveUp = run.arrivals
      .map((_, writer) => rowAt(run, writer, end))
      .filter((row) => row.end?.kind === "gave-up");
    expect(gaveUp).toHaveLength(9);
    for (const row of gaveUp) {
      expect(row.tone).toBe("fail");
      expect(row.spans.at(-1)).toMatchObject({ tone: "fail" });
      expect(row.marks.at(-1)).toMatchObject({ shape: "cut", tone: "fail" });
    }
  });
});

describe("optimistic locking stage matches the recorded runs and the examples", () => {
  it("sends the statements the recorded runs sent, with the example's placeholder for the body", () => {
    for (const run of VERIFIED.runs) {
      expect(run.steps.find((step) => step.action === "read")?.statement).toBe(READ_SQL);
      expect(losingWrite(run).statement.replace("body = 'B'", "body = $2")).toBe(writeSql(1));
    }
    const ts = readFileSync(resolve(SNIPPETS, "optimisticLocking.ts"), "utf8");
    expect(ts).toContain("version = version + 1 WHERE id = $1 AND version = $3");
  });

  it("names the engines where the losing write changed 0 rows without an error", () => {
    expect(zeroRowEngines(VERIFIED)).toEqual(["PostgreSQL 17.12", "MySQL 8.4.13"]);
    expect(
      losingWrite(
        findRun(VERIFIED, { db: "postgresql", scenario: "in-flight", isolation: "READ COMMITTED" }),
      ),
    ).toMatchObject({ affected: 0, result: "ok" });
  });

  it("writes ETags the way etag.go does", () => {
    const go = readFileSync(resolve(SNIPPETS, "etag.go"), "utf8");
    expect(go).toContain('fmt.Sprintf(`"v%d"`, version)');
    expect(go).toContain("http.StatusPreconditionFailed");
    expect(go).toContain("http.StatusPreconditionRequired");
    expect(etag(3)).toBe('"v3"');
  });
});

describe("optimistic locking thumbnail", () => {
  it("holds on the end: four commits on both lanes, six conflicts on the version check", () => {
    const now = thumbnailNow(THUMBNAIL_SCENARIO.stillAtMs);
    const { optimistic, pessimistic } = THUMBNAIL_SCENARIO.runs;
    expect(countsAt(optimistic, now).conflicts).toBe(6);
    expect(progressAt(optimistic, now).commits).toBe(4);
    expect(progressAt(pessimistic, now).commits).toBe(4);
    expect(THUMBNAIL_SCENARIO.axisMs).toBe(1250);
  });
});

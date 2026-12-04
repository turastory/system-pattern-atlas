import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { simulate, THUMBNAIL } from "@/entities/pattern/catalog/write-ahead-log/simulation";
import { VERIFIED } from "@/entities/pattern/catalog/write-ahead-log/verifiedRuns";

const RESULTS = resolve(process.cwd(), "evidence/verify/write-ahead-log/results.tsv");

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

describe("verifiedRuns.ts matches results.tsv", () => {
  it("has every recorded step with its value", () => {
    const rows = readResults();
    expect(VERIFIED.runs.flatMap((run) => run.steps)).toHaveLength(rows.length);
    for (const row of rows) {
      const run = VERIFIED.runs.find(
        (candidate) => `${candidate.db}/${candidate.scenario}` === row.run_id,
      );
      const step = run?.steps.find((candidate) => candidate.step === Number(row.step));
      expect(step, `${row.run_id} ${row.step}`).toMatchObject({
        key: row.key,
        statement: row.statement,
        value: row.value,
      });
    }
  });
});

describe("write-ahead log model", () => {
  it("leaves a transaction half applied when pages are written in place and the crash comes between them", () => {
    const run = simulate({ scenario: "in-place" });
    expect(run.outcome).toBe("half-applied");
    expect(run.frames.at(-1)?.disk).toMatchObject({ A: { value: 1 }, B: { value: 0 } });
  });

  it("flushes only the log at commit and redoes both pages after the crash", () => {
    const run = simulate({ scenario: "wal" });
    const commit = run.frames.find((frame) => frame.action?.kind === "commit");
    expect(commit?.log.flushed).toBe(3);
    expect(commit?.disk).toMatchObject({ A: { value: 0 }, B: { value: 0 } });
    expect(run).toMatchObject({ outcome: "recovered", replayed: 2 });
    expect(run.frames.at(-1)?.disk).toMatchObject({ A: { value: 1 }, B: { value: 1 } });
  });

  it("replays only what came after the checkpoint", () => {
    const run = simulate({ scenario: "checkpoint" });
    expect(run).toMatchObject({ outcome: "recovered", durableUpdates: 3, replayed: 1 });
  });

  it("loses the acknowledged commits the WAL writer had not flushed", () => {
    const run = simulate({ scenario: "async" });
    expect(run).toMatchObject({ outcome: "lost", lost: ["T2", "T3"] });
    expect(run.frames.at(-1)?.disk).toMatchObject({
      A: { value: 1 },
      B: { value: 0 },
      C: { value: 0 },
    });
  });

  it("loops the WAL commit and recovery on the thumbnail", () => {
    expect(THUMBNAIL.scenario).toBe("wal");
  });
});

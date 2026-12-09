import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  RECORDED,
  RUNS,
  type RecordedRun,
} from "@/entities/pattern/catalog/cap-theorem/recordedRuns";
import { runLab } from "@/entities/pattern/catalog/cap-theorem/simulation";
import type { Mode } from "@/snippets/cap-theorem/capCounter";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/cap-theorem/results.tsv"), "utf8")
    .trim()
    .split("\n")
    .map((line) => {
      const tab = line.indexOf("\t");
      return [line.slice(0, tab), line.slice(tab + 1)];
    }),
);
const fields = (key: string): Record<string, string> =>
  Object.fromEntries(
    (meta[key] ?? "")
      .split(" ")
      .filter((pair) => pair.includes("="))
      .map((pair) => {
        const eq = pair.indexOf("=");
        return [pair.slice(0, eq), pair.slice(eq + 1)];
      }),
  );
const snake = (name: string) => name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);

const MODES: Record<keyof typeof RUNS, { readonly mode: Mode; readonly partition: boolean }> = {
  noPartitionCp: { mode: "cp", partition: false },
  noPartitionLww: { mode: "ap-lww", partition: false },
  noPartitionMerge: { mode: "ap-merge", partition: false },
  partitionCp: { mode: "cp", partition: true },
  partitionLww: { mode: "ap-lww", partition: true },
  partitionMerge: { mode: "ap-merge", partition: true },
};

describe("cap-theorem recorded runs match results.tsv", () => {
  it("records the date, versions and passing, repeatable runs", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.mysqld?.startsWith(`${RECORDED.mysqld} `)).toBe(true);
    expect(meta.lab_test).toBe("PASS");
    expect(meta.lab_same_on_cpu4).toBe("true");
    expect(meta.lab_deterministic).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
    expect(fields("config")).toEqual({
      replicas: "3",
      ticks: "300",
      partition_from: "100",
      partition_until: "200",
      minority: "2",
      inc_share: "0.50",
      seed: "1",
    });
  });

  it.each(Object.entries(RUNS) as [keyof typeof RUNS, RecordedRun][])(
    "%s has the recorded numbers",
    (name, run) => {
      const f = fields(`run_${snake(name)}`);
      expect({
        requests: f.requests,
        answered: f.answered,
        minority: f.min_requests,
        minorityAnswered: f.min_answered,
        minorityStale: f.min_stale,
        majority: f.maj_requests,
        majorityAnswered: f.maj_answered,
        majorityStale: f.maj_stale,
        acked: f.acked,
        staleReads: f.stale_reads,
        staleAfterHeal: f.stale_after_heal,
        final: f.final,
        lost: f.lost,
      }).toEqual({
        requests: String(run.requests),
        answered: String(run.answered),
        minority: String(run.minority.requests),
        minorityAnswered: String(run.minority.answered),
        minorityStale: String(run.minority.stale),
        majority: String(run.majority.requests),
        majorityAnswered: String(run.majority.answered),
        majorityStale: String(run.majority.stale),
        acked: String(run.acked),
        staleReads: String(run.staleReads),
        staleAfterHeal: String(run.staleAfterHeal),
        final: String(run.final),
        lost: String(run.lost),
      });
      const partitioned = MODES[name].partition;
      expect(f.available_and_consistent).toBe(String(!partitioned));
    },
  );

  it.each(Object.entries(RUNS) as [keyof typeof RUNS, RecordedRun][])(
    "%s comes out the same from the TypeScript snippet",
    (name, run) => {
      const { mode, partition } = MODES[name];
      const ts = runLab(mode, partition);
      expect({
        answered: ts.report.answered,
        acked: ts.report.acked,
        staleReads: ts.report.staleReads,
        final: ts.final,
        lost: ts.report.lost,
        minority: ts.minority,
        majority: ts.majority,
      }).toEqual({
        answered: run.answered,
        acked: run.acked,
        staleReads: run.staleReads,
        final: run.final,
        lost: run.lost,
        minority: {
          requests: run.minority.requests,
          answered: run.minority.answered,
          staleReads: run.minority.stale,
        },
        majority: {
          requests: run.majority.requests,
          answered: run.majority.answered,
          staleReads: run.majority.stale,
        },
      });
    },
  );

  it("validated the snippet's config with mysqld, which rejects typos and clamps numbers", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/cap-theorem/group-replication.cnf"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(meta.cnf_sha256);
    expect(meta.validate_config).toBe("exit=0");
    expect(meta.effective_unreachable_majority_timeout).toBe("file=30 default=0");
    expect(meta.effective_exit_state_action).toBe("file=READ_ONLY default=READ_ONLY");
    for (const broken of ["broken_typo", "broken_exit_action", "broken_suffix"])
      expect(meta[broken], broken).toMatch(/^exit=1 /);
    expect(meta.clamped_negative).toBe("exit=0 effective=0");
  });
});

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { RECORDED, RUNS, type RecordedRun } from "@/entities/pattern/catalog/pacelc/recordedRuns";
import {
  CONFIGS,
  LAB,
  ONE_WAY,
  percentile,
  runLab,
  type RunId,
} from "@/entities/pattern/catalog/pacelc/simulation";

// Vitest runs from site/; the recorded runs are copied next to it under evidence/.
const meta = Object.fromEntries(
  readFileSync(resolve(process.cwd(), "evidence/verify/pacelc/results.tsv"), "utf8")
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
const ms = (value: number) => value.toFixed(1);
const entries = Object.entries(RUNS) as [RunId, RecordedRun][];

describe("pacelc recorded runs match results.tsv", () => {
  it("records the date, versions, workload and passing, repeatable runs", () => {
    expect(meta.date).toBe(RECORDED.date);
    expect(meta.go).toBe(RECORDED.go);
    expect(meta.cpu).toBe(RECORDED.cpu);
    expect(meta.mysqld?.startsWith(`${RECORDED.mysqld} `)).toBe(true);
    expect(meta.lab_test).toBe("PASS");
    expect(meta.lab_same_on_cpu4).toBe("true");
    expect(meta.lab_deterministic).toBe("count=10 cpu=1,2,4 PASS");
    expect(meta.snippet_go_test).toBe("count=10 cpu=1,2,4 PASS");
    expect(fields("config")).toEqual({
      one_way_ms: `0-1:${ONE_WAY[0][1]},0-2:${ONE_WAY[0][2]},1-2:${ONE_WAY[1][2]},local:${ONE_WAY[0][0]}`,
      jitter: LAB.jitter.toFixed(2),
      seed: String(LAB.seed),
      duration_ms: String(LAB.durationMs),
      write_every_ms: String(LAB.writeEveryMs),
      read_every_ms: String(LAB.readEveryMs),
      read_offset_ms: String(LAB.readOffsetMs),
      reader_region: String(LAB.reader),
    });
  });

  it.each(entries)("%s has the recorded numbers", (name, run) => {
    const f = fields(`run_${snake(name)}`);
    expect(f).toEqual({
      acks: String(CONFIGS[name].acks),
      read_from: CONFIGS[name].readFrom.join(","),
      writes: String(RECORDED.writes),
      write_min_ms: ms(run.write.min),
      write_p50_ms: ms(run.write.p50),
      write_p99_ms: ms(run.write.p99),
      write_bound_ms: ms(run.write.bound),
      reads: String(RECORDED.reads),
      read_min_ms: ms(run.read.min),
      read_p50_ms: ms(run.read.p50),
      read_p99_ms: ms(run.read.p99),
      read_bound_ms: ms(run.read.bound),
      stale: String(run.stale),
      stale_share: (run.stale / RECORDED.reads).toFixed(4),
    });
  });

  it.each(entries)("%s comes out the same from the TypeScript snippet", (name, run) => {
    const ts = runLab(name);
    expect({
      writes: ts.writes.length,
      reads: ts.reads.length,
      writeMin: ms(Math.min(...ts.writes)),
      writeP50: ms(percentile(ts.writes, 50)),
      writeP99: ms(percentile(ts.writes, 99)),
      readMin: ms(Math.min(...ts.reads)),
      readP50: ms(percentile(ts.reads, 50)),
      readP99: ms(percentile(ts.reads, 99)),
      stale: ts.stale,
    }).toEqual({
      writes: RECORDED.writes,
      reads: RECORDED.reads,
      writeMin: ms(run.write.min),
      writeP50: ms(run.write.p50),
      writeP99: ms(run.write.p99),
      readMin: ms(run.read.min),
      readP50: ms(run.read.p50),
      readP99: ms(run.read.p99),
      stale: run.stale,
    });
  });

  it("never measured a latency below the round trips a configuration waits for", () => {
    for (const [, run] of entries) {
      expect(run.write.min).toBeGreaterThanOrEqual(run.write.bound);
      expect(run.read.min).toBeGreaterThanOrEqual(run.read.bound);
    }
  });

  it("validated the snippet's config with mysqld, which rejects typos and unknown values", () => {
    const file = readFileSync(
      resolve(process.cwd(), "src/snippets/pacelc/group-replication-consistency.cnf"),
    );
    expect(createHash("sha256").update(file).digest("hex")).toBe(meta.cnf_sha256);
    expect(meta.validate_config).toBe("exit=0");
    expect(meta.effective_consistency).toBe("file=AFTER default=EVENTUAL");
    for (const broken of ["broken_typo", "broken_value", "broken_lowercase_dash"])
      expect(meta[broken], broken).toMatch(/^exit=1 /);
  });
});
